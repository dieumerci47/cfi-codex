-- =============================================================================
-- Durcissement suite à la Red Team du 2026-11-29.
-- Corrige : suppression de fichiers d'autrui via chemins de stockage forgés,
-- intrusion dans les conversations, compteurs / mise en avant truqués,
-- contournement du bannissement, spam de notifications/push, absence de
-- limites (texte, fichiers, débit), fonctions exposées à anon, secret en clair.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Chemins de stockage : un utilisateur ne peut référencer QUE ses fichiers
--    (préfixe <auth.uid()>/). Bloque l'attaque « je pointe ma ligne sur le
--    fichier d'un autre puis je la supprime → le trigger efface son fichier ».
-- -----------------------------------------------------------------------------
create or replace function public.guard_storage_path()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  col  text := tg_argv[0];
  newp text := to_jsonb(new) ->> col;
  me   uuid := auth.uid();
begin
  if me is null or coalesce(current_setting('app.admin_rpc', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'UPDATE' and newp is not distinct from (to_jsonb(old) ->> col) then
    return new;
  end if;
  if newp is null then
    return new;
  end if;
  if split_part(newp, '/', 1) <> me::text or newp like '%..%' then
    raise exception 'Chemin de fichier invalide.' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_storage_path on public.resources;
create trigger trg_guard_storage_path before insert or update of storage_path
  on public.resources for each row execute function public.guard_storage_path('storage_path');

drop trigger if exists trg_guard_storage_path on public.post_media;
create trigger trg_guard_storage_path before insert or update of storage_path
  on public.post_media for each row execute function public.guard_storage_path('storage_path');

drop trigger if exists trg_guard_storage_path on public.statuses;
create trigger trg_guard_storage_path before insert or update of media_path
  on public.statuses for each row execute function public.guard_storage_path('media_path');

-- Défense en profondeur : les triggers de nettoyage ne suppriment plus que
-- des fichiers qui appartiennent réellement à la ligne supprimée.
create or replace function public.cleanup_resource_storage()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.storage_path is not null
     and not exists (select 1 from resources r
                     where r.storage_path = old.storage_path and r.id <> old.id) then
    perform set_config('storage.allow_delete_query', 'true', true);
    delete from storage.objects
      where bucket_id = 'resources' and name = old.storage_path;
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
    perform set_config('storage.allow_delete_query', 'true', true);
    delete from storage.objects
      where bucket_id = 'post-media' and name = old.storage_path;
  end if;
  return old;
end $$;

create or replace function public.cleanup_status_storage()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.media_path is not null
     and split_part(old.media_path, '/', 1) = old.author_id::text then
    perform set_config('storage.allow_delete_query', 'true', true);
    delete from storage.objects
      where bucket_id = 'status-media' and name = old.media_path;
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
      perform set_config('storage.allow_delete_query', 'true', true);
      delete from storage.objects where bucket_id = 'avatars' and name = oldpath;
    end if;
  end if;
  return new;
end $$;

-- Avatar : uniquement une URL de notre bucket, dans le dossier du propriétaire
-- (bloque aussi les pixels de tracking externes).
create or replace function public.protect_profile_privileged()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('app.admin_rpc', true), '') = 'on' then
    return new;
  end if;
  if auth.uid() is null then
    return new;
  end if;

  if new.role is distinct from old.role then
    raise exception 'Seul un super-administrateur peut changer un rôle.'
      using errcode = '42501';
  end if;

  if (new.is_banned, new.banned_reason, new.banned_at, new.is_verified)
     is distinct from (old.is_banned, old.banned_reason, old.banned_at, old.is_verified) then
    raise exception 'Tu n’as pas les droits pour cette action.'
      using errcode = '42501';
  end if;

  if new.avatar_url is distinct from old.avatar_url and new.avatar_url is not null
     and (new.avatar_url not like
            'https://emkzxujdulnmzkqzmbfa.supabase.co/storage/v1/object/public/avatars/'
            || old.id::text || '/%'
          or new.avatar_url like '%..%') then
    raise exception 'Image de profil invalide.' using errcode = '42501';
  end if;

  if old.id <> auth.uid() and old.role in ('admin','superadmin')
     and not is_superadmin()
     and (new.username, new.full_name, new.bio, new.promo, new.avatar_url)
         is distinct from (old.username, old.full_name, old.bio, old.promo, old.avatar_url) then
    raise exception 'Impossible de modifier le profil d’un autre administrateur.'
      using errcode = '42501';
  end if;

  return new;
end $$;

-- -----------------------------------------------------------------------------
-- 2. Privilèges par colonne : compteurs, mise en avant, statut de feedback,
--    expiration des statuts… ne sont plus écrivables par les utilisateurs.
--    (Les triggers/RPC SECURITY DEFINER ne sont pas concernés.)
-- -----------------------------------------------------------------------------
revoke insert, update on public.profiles from anon, authenticated;
grant update (username, full_name, bio, promo, avatar_url, accent_color)
  on public.profiles to authenticated;

revoke insert, update on public.posts from anon, authenticated;
grant insert (author_id, body, collection_id) on public.posts to authenticated;
grant update (body, collection_id) on public.posts to authenticated;

revoke insert, update on public.comments from anon, authenticated;
grant insert (post_id, author_id, body) on public.comments to authenticated;
grant update (body) on public.comments to authenticated;

revoke insert, update on public.collections from anon, authenticated;
grant insert (owner_id, title, description, subject_id, visibility)
  on public.collections to authenticated;
grant update (title, description, subject_id, visibility)
  on public.collections to authenticated;

revoke insert, update on public.resources from anon, authenticated;
grant insert (collection_id, parent_id, kind, name, storage_path, mime_type,
              size_bytes, note_content) on public.resources to authenticated;
grant update (parent_id, name, note_content) on public.resources to authenticated;

revoke insert, update on public.post_media from anon, authenticated;
grant insert (post_id, storage_path, kind) on public.post_media to authenticated;

revoke insert, update on public.statuses from anon, authenticated;
grant insert (author_id, media_path, caption, background) on public.statuses to authenticated;

revoke insert, update on public.messages from anon, authenticated;
grant insert (conversation_id, sender_id, body, resource_id) on public.messages to authenticated;

revoke insert, update on public.conversations from anon, authenticated;
grant insert (is_group, title, created_by) on public.conversations to authenticated;
grant update (title) on public.conversations to authenticated;

revoke insert, update on public.conversation_members from anon, authenticated;
grant insert (conversation_id, user_id, role) on public.conversation_members to authenticated;
grant update (last_read_at) on public.conversation_members to authenticated;

revoke insert, update on public.notifications from anon, authenticated;
grant update (read) on public.notifications to authenticated;

revoke insert, update on public.feedback from anon, authenticated;
grant insert (user_id, category, message) on public.feedback to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Conversations : on ne peut plus s'inviter soi-même dans une conversation.
--    Seul le créateur ajoute des membres (lui-même ou ses amis).
-- -----------------------------------------------------------------------------
drop policy if exists cm_insert on public.conversation_members;
create policy cm_insert on public.conversation_members
  for insert to authenticated
  with check (
    is_conversation_owner(conversation_id)
    and (user_id = auth.uid() or are_friends(auth.uid(), user_id))
  );

-- -----------------------------------------------------------------------------
-- 4. RPC de messagerie : bannissement, amitié et taille respectés.
-- -----------------------------------------------------------------------------
create or replace function public.get_or_create_dm(other uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  cid uuid;
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Non authentifié'; end if;
  if is_banned_user() then raise exception 'Ton compte est suspendu.'; end if;
  if other = me then raise exception 'Impossible de discuter avec soi-même'; end if;
  if not exists (select 1 from profiles where id = other) then
    raise exception 'Utilisateur introuvable';
  end if;
  if not public.are_friends(me, other) then
    raise exception 'Vous devez être amis (abonnement mutuel) pour discuter';
  end if;

  select c.id into cid
  from conversations c
  join conversation_members m1 on m1.conversation_id = c.id and m1.user_id = me
  join conversation_members m2 on m2.conversation_id = c.id and m2.user_id = other
  where c.is_group = false
    and (select count(*) from conversation_members mm where mm.conversation_id = c.id) = 2
  limit 1;

  if cid is not null then return cid; end if;

  insert into conversations (is_group, created_by) values (false, me) returning id into cid;
  insert into conversation_members (conversation_id, user_id, role)
  values (cid, me, 'admin'), (cid, other, 'member');
  return cid;
end $$;

create or replace function public.send_status_reply(p_status_id uuid, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  author uuid;
  exp timestamptz;
  cid uuid;
begin
  if me is null then raise exception 'Non authentifié'; end if;
  if is_banned_user() then raise exception 'Ton compte est suspendu.'; end if;
  if coalesce(trim(p_body), '') = '' then raise exception 'Message vide.'; end if;
  if length(p_body) > 4000 then raise exception 'Message trop long.'; end if;
  if (select count(*) from messages where sender_id = me
        and created_at > now() - interval '5 minutes') >= 60 then
    raise exception 'Trop d’actions en peu de temps. Réessaie dans un moment.';
  end if;

  select author_id, expires_at into author, exp from statuses where id = p_status_id;
  if author is null then raise exception 'Statut introuvable'; end if;
  if exp <= now() then raise exception 'Ce statut a expiré'; end if;
  if author = me then raise exception 'Impossible de répondre à son propre statut'; end if;
  if not exists (
    select 1 from follows f where f.follower_id = me and f.following_id = author
  ) then
    raise exception 'Tu ne peux pas répondre à ce statut';
  end if;

  select c.id into cid
  from conversations c
  join conversation_members m1 on m1.conversation_id = c.id and m1.user_id = me
  join conversation_members m2 on m2.conversation_id = c.id and m2.user_id = author
  where c.is_group = false
    and (select count(*) from conversation_members mm where mm.conversation_id = c.id) = 2
  limit 1;

  if cid is null then
    -- Même règle que get_or_create_dm : une nouvelle discussion exige l'amitié.
    if not public.are_friends(me, author) then
      raise exception 'Vous devez être amis (abonnement mutuel) pour discuter';
    end if;
    insert into conversations (is_group, created_by) values (false, me) returning id into cid;
    insert into conversation_members (conversation_id, user_id, role)
    values (cid, me, 'admin'), (cid, author, 'member');
  end if;

  insert into messages (conversation_id, sender_id, body, status_id)
  values (cid, me, trim(p_body), p_status_id);

  return cid;
end $$;

-- -----------------------------------------------------------------------------
-- 5. Limites de taille des textes (toutes les données actuelles les respectent).
-- -----------------------------------------------------------------------------
alter table public.posts         add constraint posts_body_len         check (length(body) <= 5000);
alter table public.comments      add constraint comments_body_len      check (length(body) <= 2000);
alter table public.messages      add constraint messages_body_len      check (length(body) <= 4000);
alter table public.profiles      add constraint profiles_bio_len       check (length(bio) <= 500);
alter table public.profiles      add constraint profiles_username_len  check (length(username) <= 30);
alter table public.profiles      add constraint profiles_full_name_len check (length(full_name) <= 80);
alter table public.profiles      add constraint profiles_promo_len     check (length(promo) <= 60);
alter table public.profiles      add constraint profiles_avatar_len    check (length(avatar_url) <= 500);
alter table public.collections   add constraint collections_title_len  check (length(title) <= 120);
alter table public.collections   add constraint collections_desc_len   check (length(description) <= 2000);
alter table public.resources     add constraint resources_name_len     check (length(name) <= 255);
alter table public.resources     add constraint resources_note_len     check (length(note_content) <= 500000);
alter table public.statuses      add constraint statuses_caption_len   check (length(caption) <= 500);
alter table public.feedback      add constraint feedback_message_len   check (length(message) <= 5000);
alter table public.conversations add constraint conversations_title_len check (length(title) <= 100);
alter table public.push_subscriptions add constraint push_endpoint_host check (
  length(endpoint) <= 1000 and endpoint ~ ('^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com'
    || '|[a-z0-9.-]+\.notify\.windows\.com|web\.push\.apple\.com|[a-z0-9.-]+\.push\.apple\.com)/')
);

-- -----------------------------------------------------------------------------
-- 6. Limites de débit (anti-spam / anti-saturation).
-- -----------------------------------------------------------------------------
create or replace function public.enforce_rate_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  col text := tg_argv[0];
  lim int := tg_argv[1]::int;
  win interval := tg_argv[2]::interval;
  me uuid := auth.uid();
  n int;
begin
  if me is null or coalesce(current_setting('app.admin_rpc', true), '') = 'on' then
    return new;
  end if;
  execute format('select count(*) from %I.%I where %I = $1 and created_at > now() - $2',
                 tg_table_schema, tg_table_name, col)
    into n using me, win;
  if n >= lim then
    raise exception 'Trop d’actions en peu de temps. Réessaie dans un moment.'
      using errcode = 'P0001';
  end if;
  return new;
end $$;

create index if not exists follows_follower_created_idx  on public.follows (follower_id, created_at);
create index if not exists likes_user_created_idx        on public.likes (user_id, created_at);
create index if not exists posts_author_created_idx      on public.posts (author_id, created_at);
create index if not exists comments_author_created_idx   on public.comments (author_id, created_at);
create index if not exists messages_sender_created_idx   on public.messages (sender_id, created_at);
create index if not exists statuses_author_created_idx   on public.statuses (author_id, created_at);
create index if not exists collections_owner_created_idx on public.collections (owner_id, created_at);
create index if not exists conversations_creator_created_idx on public.conversations (created_by, created_at);
create index if not exists feedback_user_created_idx     on public.feedback (user_id, created_at);

create trigger trg_rate_follows       before insert on public.follows       for each row execute function public.enforce_rate_limit('follower_id', '100', '1 hour');
create trigger trg_rate_likes         before insert on public.likes         for each row execute function public.enforce_rate_limit('user_id',     '300', '1 hour');
create trigger trg_rate_posts         before insert on public.posts         for each row execute function public.enforce_rate_limit('author_id',   '20',  '1 hour');
create trigger trg_rate_comments      before insert on public.comments      for each row execute function public.enforce_rate_limit('author_id',   '60',  '1 hour');
create trigger trg_rate_messages      before insert on public.messages      for each row execute function public.enforce_rate_limit('sender_id',   '60',  '5 minutes');
create trigger trg_rate_statuses      before insert on public.statuses      for each row execute function public.enforce_rate_limit('author_id',   '20',  '1 day');
create trigger trg_rate_collections   before insert on public.collections   for each row execute function public.enforce_rate_limit('owner_id',    '20',  '1 hour');
create trigger trg_rate_conversations before insert on public.conversations for each row execute function public.enforce_rate_limit('created_by',  '30',  '1 hour');
create trigger trg_rate_feedback      before insert on public.feedback      for each row execute function public.enforce_rate_limit('user_id',     '10',  '1 day');

-- Notifications : dédoublonnage (follow/unfollow en boucle, like/unlike…) et
-- regroupement des modifications de collection (un import de 500 fichiers ne
-- produit plus qu'une notification par membre).
create or replace function public.notify_on_follow()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from notifications
                 where user_id = new.following_id and actor_id = new.follower_id
                   and type = 'follow' and created_at > now() - interval '24 hours') then
    insert into notifications (user_id, actor_id, type)
    values (new.following_id, new.follower_id, 'follow');
  end if;
  return new;
end $$;

create or replace function public.notify_on_resource_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  actor uuid := auth.uid();
  owner uuid;
  rec uuid;
begin
  if tg_op = 'UPDATE'
     and new.name is not distinct from old.name
     and new.note_content is not distinct from old.note_content then
    return new;
  end if;

  select owner_id into owner from collections where id = new.collection_id;

  for rec in
    select uid from (
      select owner as uid
      union
      select user_id from collection_members where collection_id = new.collection_id
    ) r
    where uid is not null
      and uid <> coalesce(actor, '00000000-0000-0000-0000-000000000000'::uuid)
  loop
    if not exists (select 1 from notifications n
                   where n.user_id = rec and n.type = 'collection_change'
                     and n.collection_id = new.collection_id and n.read = false
                     and n.created_at > now() - interval '30 minutes') then
      insert into notifications (user_id, actor_id, type, collection_id, resource_id)
      values (rec, actor, 'collection_change', new.collection_id, new.id);
    end if;
  end loop;

  if actor is not null then
    insert into resource_seen (user_id, resource_id, seen_at)
    values (actor, new.id, now())
    on conflict (user_id, resource_id) do update set seen_at = excluded.seen_at;
  end if;

  return new;
end $$;

-- Like : pas de nouvelle notification pour le même post/acteur dans les 24 h.
create or replace function public.notify_on_like()
returns trigger language plpgsql security definer set search_path = public as $$
declare author uuid;
begin
  select author_id into author from posts where id = new.post_id;
  if author is not null and author <> new.user_id
     and not exists (select 1 from notifications
                     where user_id = author and actor_id = new.user_id and type = 'like'
                       and post_id = new.post_id
                       and created_at > now() - interval '24 hours') then
    insert into notifications (user_id, actor_id, type, post_id)
    values (author, new.user_id, 'like', new.post_id);
  end if;
  return new;
end $$;

create index if not exists notifications_dedupe_idx
  on public.notifications (user_id, type, created_at desc);

-- -----------------------------------------------------------------------------
-- 7. Fonctions exposées : rien d'appelable sans être connecté, et le balayage
--    de stockage n'est plus appelable par les clients du tout.
-- -----------------------------------------------------------------------------
revoke execute on function public.sweep_orphan_storage() from public, anon, authenticated;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and has_function_privilege('anon', p.oid, 'execute')
      and p.proname <> 'sweep_orphan_storage'
      and not exists (select 1 from pg_depend d
                      where d.objid = p.oid and d.deptype = 'e')   -- pas les fonctions d'extensions
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated, service_role', f.sig);
  end loop;
end $$;

alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon;

-- La carte d'activité ne révèle plus l'activité dans les collections privées.
create or replace function public.activity_heatmap(p_user uuid, p_weeks integer default 26)
returns table(day date, count integer)
language sql stable security definer set search_path = public as $$
  with bounds as (
    select (current_date - (least(greatest(p_weeks, 1), 104) * 7 - 1)) as start_day
  ),
  events as (
    select (r.created_at at time zone 'UTC')::date as d
    from resources r
    join collections c on c.id = r.collection_id
    where c.owner_id = p_user
      and can_view_collection(c.id)
      and r.created_at >= (select start_day from bounds)
    union all
    select (p.created_at at time zone 'UTC')::date as d
    from posts p
    where p.author_id = p_user
      and p.created_at >= (select start_day from bounds)
  )
  select d as day, count(*)::int as count
  from events
  group by d
  order by d;
$$;

alter function public.search_courses(text) set search_path = public;

-- Les matières sont gérées par l'admin (RPC admin_upsert_subject) uniquement.
drop policy if exists subjects_insert_authenticated on public.subjects;

-- -----------------------------------------------------------------------------
-- 8. Secret du webhook push : sorti du code SQL, rangé dans Vault.
--    (La valeur est créée hors migration, voir vault secret 'push_webhook_secret'.)
-- -----------------------------------------------------------------------------
create or replace function public.notify_push_on_notification()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_secret text;
begin
  select decrypted_secret into v_secret
  from vault.decrypted_secrets where name = 'push_webhook_secret';
  if v_secret is null then
    return new;
  end if;
  perform net.http_post(
    url := 'https://emkzxujdulnmzkqzmbfa.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-webhook-secret', v_secret),
    body := jsonb_build_object('record', to_jsonb(new))
  );
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- 9. Domaine d'école imposé côté serveur (plus seulement dans le formulaire).
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare dom text;
begin
  select nullif(trim(both '@ ' from value #>> '{}'), '') into dom
  from app_settings where key = 'signup_email_domain';
  if dom is not null and lower(new.email) not like '%@' || lower(dom) then
    raise exception 'Inscription réservée aux adresses @%.', dom;
  end if;
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- 10. Buckets : taille maximale et types autorisés.
-- -----------------------------------------------------------------------------
update storage.buckets set file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/avif','image/heic','image/heif']
  where id = 'avatars';
update storage.buckets set file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/avif','image/heic','image/heif']
  where id in ('post-media', 'status-media');
update storage.buckets set file_size_limit = 52428800
  where id = 'resources';
