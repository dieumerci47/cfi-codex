-- Suppression de compte et nettoyage des fichiers, version fiable.
--
-- 1) Les fichiers ne sont plus supprimés en SQL (delete from storage.objects),
--    ce qui ne retire que la référence et laisse le fichier orphelin dans le
--    bucket (cf. doc Supabase « Delete Objects »). Les triggers déposent
--    désormais le chemin dans private.storage_trash ; l'Edge Function
--    `cleanup-worker` les efface par l'API Storage.
-- 2) Effacement des données d'audience (PostHog) des comptes supprimés :
--    file private.analytics_erasure, traitée par le même worker.
-- 3) Suppression d'un compte : les cours co-édités sont transmis au plus
--    ancien éditeur au lieu d'être détruits avec les fichiers des autres.

-- ---------------------------------------------------------------------------
-- Files d'attente
-- ---------------------------------------------------------------------------
create table if not exists private.storage_trash (
  id bigint generated always as identity primary key,
  bucket text not null,
  path text not null,
  queued_at timestamptz not null default now(),
  attempts int not null default 0,
  unique (bucket, path)
);

create table if not exists private.analytics_erasure (
  id bigint generated always as identity primary key,
  user_id uuid not null unique,
  queued_at timestamptz not null default now(),
  attempts int not null default 0
);

revoke all on private.storage_trash, private.analytics_erasure from public, anon, authenticated;

create or replace function private.trash_file(p_bucket text, p_path text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.storage_trash (bucket, path)
  values (p_bucket, p_path)
  on conflict (bucket, path) do nothing;
$$;

revoke execute on function private.trash_file(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Triggers de nettoyage : mise en file au lieu du delete SQL
-- ---------------------------------------------------------------------------
create or replace function public.cleanup_resource_storage()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.storage_path is not null
     and not exists (select 1 from resources r
                     where r.storage_path = old.storage_path and r.id <> old.id) then
    perform private.trash_file('resources', old.storage_path);
  end if;
  return old;
end $$;

create or replace function public.cleanup_post_media_storage()
returns trigger language plpgsql security definer set search_path = public as $$
declare author uuid;
begin
  select author_id into author from posts where id = old.post_id;
  if old.storage_path is not null
     and (author is null or split_part(old.storage_path, '/', 1) = author::text)
     and not exists (select 1 from post_media m
                     where m.storage_path = old.storage_path and m.id <> old.id) then
    perform private.trash_file('post-media', old.storage_path);
  end if;
  return old;
end $$;

create or replace function public.cleanup_status_storage()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.media_path is not null
     and split_part(old.media_path, '/', 1) = old.author_id::text then
    perform private.trash_file('status-media', old.media_path);
  end if;
  return old;
end $$;

create or replace function public.cleanup_old_avatar()
returns trigger language plpgsql security definer set search_path = public as $$
declare oldpath text;
begin
  if new.avatar_url is distinct from old.avatar_url and old.avatar_url is not null then
    oldpath := split_part(old.avatar_url, '/avatars/', 2);
    if oldpath <> '' and split_part(oldpath, '/', 1) = old.id::text then
      perform private.trash_file('avatars', oldpath);
    end if;
  end if;
  return new;
end $$;

-- Balayage hebdomadaire des fichiers sans référence : mise en file (et plus
-- de suppression SQL). Délai de grâce d'un jour pour ne pas viser un fichier
-- en cours d'envoi dont la ligne n'est pas encore créée.
create or replace function public.sweep_orphan_storage()
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into private.storage_trash (bucket, path)
  select o.bucket_id, o.name
  from storage.objects o
  where o.created_at < now() - interval '1 day'
    and (
      (o.bucket_id = 'post-media'
        and not exists (select 1 from post_media m where m.storage_path = o.name))
      or (o.bucket_id = 'resources'
        and not exists (select 1 from resources r where r.storage_path = o.name))
      or (o.bucket_id = 'status-media'
        and not exists (select 1 from statuses s where s.media_path = o.name))
      or (o.bucket_id = 'avatars'
        and not exists (select 1 from profiles p
                        where split_part(p.avatar_url, '/avatars/', 2) = o.name))
    )
  on conflict (bucket, path) do nothing;
end $$;

-- ---------------------------------------------------------------------------
-- Suppression d'un compte (utilisée par l'utilisateur ET par l'admin)
-- ---------------------------------------------------------------------------
create or replace function private.purge_account(p_uid uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  heir uuid;
begin
  -- 1) Cours co-édités : transmis au plus ancien éditeur (ses fichiers et
  --    ceux des autres éditeurs restent). Les cours sans éditeur partent
  --    avec le compte.
  for c in select id from public.collections where owner_id = p_uid loop
    select m.user_id into heir
    from public.collection_members m
    where m.collection_id = c.id and m.role = 'editor' and m.user_id <> p_uid
    order by m.created_at, m.user_id
    limit 1;

    if heir is not null then
      update public.collections set owner_id = heir where id = c.id;
      delete from public.collection_members
      where collection_id = c.id and user_id = heir;
    end if;
  end loop;

  -- 2) Conversations. conversations.created_by est obligatoire : sans ce
  --    bloc, la cascade échouait (SET NULL sur une colonne NOT NULL) et
  --    la suppression du compte était refusée.
  --    • à deux : supprimées (il ne resterait qu'une personne) ;
  --    • groupes : transmis au plus ancien autre membre, ou supprimés s'il
  --      n'y en a plus.
  delete from public.conversations conv
  where conv.is_group = false
    and exists (select 1 from public.conversation_members m
                where m.conversation_id = conv.id and m.user_id = p_uid);

  for c in select id from public.conversations where created_by = p_uid loop
    select m.user_id into heir
    from public.conversation_members m
    where m.conversation_id = c.id and m.user_id <> p_uid
    order by m.joined_at, m.user_id
    limit 1;

    if heir is null then
      delete from public.conversations where id = c.id;
    else
      update public.conversations set created_by = heir where id = c.id;
      update public.conversation_members set role = 'admin'
      where conversation_id = c.id and user_id = heir;
    end if;
  end loop;

  -- 3) Avatars (le reste des fichiers est mis en file par les triggers
  --    déclenchés par la cascade).
  insert into private.storage_trash (bucket, path)
  select 'avatars', o.name from storage.objects o
  where o.bucket_id = 'avatars' and o.name like p_uid::text || '/%'
  on conflict (bucket, path) do nothing;

  -- 4) Données d'audience à effacer chez PostHog.
  insert into private.analytics_erasure (user_id) values (p_uid)
  on conflict (user_id) do nothing;

  -- 5) Le compte ; tout ce qui lui est rattaché suit par cascade.
  delete from auth.users where id = p_uid;
end $$;

revoke execute on function private.purge_account(uuid) from public, anon, authenticated;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Non authentifié';
  end if;
  perform private.purge_account(uid);
end $$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

create or replace function public.admin_delete_user(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare t profiles;
begin
  perform _admin_assert();
  t := _admin_guard_user(p_user);
  perform _admin_log('user.delete', 'profile', p_user, jsonb_build_object(
    'username', t.username, 'full_name', t.full_name));
  perform _resolve_reports_for('profile', p_user);
  perform private.purge_account(p_user);
end $$;

-- ---------------------------------------------------------------------------
-- API du worker (service_role uniquement)
-- ---------------------------------------------------------------------------
-- p_erasures = false quand le worker n'a pas de clé PostHog : les effacements
-- restent alors en file, intacts, sans consommer de tentative.
create or replace function public.cleanup_claim(
  p_limit integer default 200,
  p_erasures boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_files jsonb;
  v_users jsonb;
begin
  with picked as (
    select id from private.storage_trash
    where attempts < 5
    order by id
    limit least(greatest(p_limit, 1), 1000)
    for update skip locked
  ), upd as (
    update private.storage_trash t set attempts = t.attempts + 1
    from picked where t.id = picked.id
    returning t.id, t.bucket, t.path
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'bucket', bucket, 'path', path)), '[]')
  into v_files from upd;

  with picked as (
    select id from private.analytics_erasure
    where p_erasures and attempts < 10
    order by id
    limit 50
    for update skip locked
  ), upd as (
    update private.analytics_erasure a set attempts = a.attempts + 1
    from picked where a.id = picked.id
    returning a.id, a.user_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'user_id', user_id)), '[]')
  into v_users from upd;

  return jsonb_build_object('files', v_files, 'erasures', v_users);
end $$;

create or replace function public.cleanup_done(
  p_file_ids bigint[] default '{}',
  p_erasure_ids bigint[] default '{}'
)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.storage_trash where id = any(p_file_ids);
  delete from private.analytics_erasure where id = any(p_erasure_ids);
$$;

-- Le worker est appelé par pg_cron avec un secret du Vault.
create or replace function public.cleanup_auth(p_secret text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'cleanup_worker_secret' and decrypted_secret = p_secret
  );
$$;

revoke execute on function public.cleanup_claim(integer, boolean) from public, anon, authenticated;
revoke execute on function public.cleanup_done(bigint[], bigint[]) from public, anon, authenticated;
revoke execute on function public.cleanup_auth(text) from public, anon, authenticated;
grant execute on function public.cleanup_claim(integer, boolean) to service_role;
grant execute on function public.cleanup_done(bigint[], bigint[]) to service_role;
grant execute on function public.cleanup_auth(text) to service_role;

-- ---------------------------------------------------------------------------
-- Planification : toutes les 10 min, seulement s'il y a du travail.
-- (Le secret `cleanup_worker_secret` est créé hors migration dans le Vault.)
-- ---------------------------------------------------------------------------
select cron.unschedule('cleanup-worker')
where exists (select 1 from cron.job where jobname = 'cleanup-worker');

select cron.schedule(
  'cleanup-worker',
  '*/10 * * * *',
  $job$
  select net.http_post(
    url := 'https://emkzxujdulnmzkqzmbfa.supabase.co/functions/v1/cleanup-worker',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cleanup-secret',
      (select decrypted_secret from vault.decrypted_secrets where name = 'cleanup_worker_secret')
    ),
    body := '{}'::jsonb
  )
  where exists (select 1 from private.storage_trash where attempts < 5)
     or exists (select 1 from private.analytics_erasure where attempts < 10);
  $job$
);
