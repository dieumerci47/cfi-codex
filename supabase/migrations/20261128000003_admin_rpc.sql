-- ============================================================
-- Admin — RPC (toutes security definer + assert admin + audit)
-- ============================================================

-- ---------- Helpers internes (non exposés) ----------
create or replace function public._admin_assert(p_super boolean default false)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not is_admin() then
    raise exception 'Accès réservé aux administrateurs.' using errcode = '42501';
  end if;
  if p_super and not is_superadmin() then
    raise exception 'Action réservée au super-administrateur.' using errcode = '42501';
  end if;
end; $$;

create or replace function public._admin_log(
  p_action text, p_type text, p_id uuid, p_meta jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into admin_audit_log(admin_id, action, target_type, target_id, metadata)
  values (auth.uid(), p_action, p_type, p_id, coalesce(p_meta, '{}'));
$$;

-- Vérifie qu'on a le droit d'agir sur un compte (pas soi-même, pas un admin
-- sauf si super-admin, jamais un super-admin).
create or replace function public._admin_guard_user(p_user uuid)
returns profiles language plpgsql security definer set search_path = public as $$
declare t profiles;
begin
  select * into t from profiles where id = p_user;
  if not found then
    raise exception 'Compte introuvable.';
  end if;
  if p_user = auth.uid() then
    raise exception 'Tu ne peux pas faire cette action sur ton propre compte.';
  end if;
  if t.role = 'superadmin' then
    raise exception 'Impossible d’agir sur un super-administrateur.' using errcode = '42501';
  end if;
  if t.role = 'admin' and not is_superadmin() then
    raise exception 'Seul un super-administrateur peut agir sur un administrateur.' using errcode = '42501';
  end if;
  return t;
end; $$;

create or replace function public._resolve_reports_for(p_type text, p_id uuid)
returns void language sql security definer set search_path = public as $$
  update reports set status = 'resolved', handled_by = auth.uid(), handled_at = now()
  where target_type = p_type and target_id = p_id and status in ('open','in_review');
$$;

create or replace function public._active_users(a timestamptz, b timestamptz)
returns bigint language sql stable security definer set search_path = public as $$
  select count(distinct uid) from (
    select author_id uid from posts where created_at >= a and created_at < b
    union all select author_id from comments where created_at >= a and created_at < b
    union all select sender_id from messages where created_at >= a and created_at < b
    union all select author_id from statuses where created_at >= a and created_at < b
    union all select c.owner_id from resources r join collections c on c.id = r.collection_id
      where r.kind <> 'folder' and r.created_at >= a and r.created_at < b
  ) s where uid is not null;
$$;

-- ============================================================
-- Statistiques
-- ============================================================
create or replace function public.admin_stats(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  f timestamptz := p_from::timestamptz;
  t timestamptz := (p_to + 1)::timestamptz;
  pf timestamptz := f - (t - f);
  onboarded bigint;
begin
  perform _admin_assert();
  select count(*) into onboarded from profiles where username is not null;

  return jsonb_build_object(
    'from', p_from, 'to', p_to,
    'users_total', onboarded,
    'users_new', (select count(*) from profiles where username is not null and created_at >= f and created_at < t),
    'users_new_prev', (select count(*) from profiles where username is not null and created_at >= pf and created_at < f),
    'users_pending', (select count(*) from profiles where username is null),
    'active_users', _active_users(f, t),
    'active_users_prev', _active_users(pf, f),
    'collections_total', (select count(*) from collections),
    'collections_new', (select count(*) from collections where created_at >= f and created_at < t),
    'collections_new_prev', (select count(*) from collections where created_at >= pf and created_at < f),
    'files_total', (select count(*) from resources where kind = 'file'),
    'files_bytes', (select coalesce(sum(size_bytes), 0) from resources where kind = 'file'),
    'files_new', (select count(*) from resources where kind = 'file' and created_at >= f and created_at < t),
    'files_new_prev', (select count(*) from resources where kind = 'file' and created_at >= pf and created_at < f),
    'posts_total', (select count(*) from posts),
    'posts_new', (select count(*) from posts where created_at >= f and created_at < t),
    'posts_new_prev', (select count(*) from posts where created_at >= pf and created_at < f),
    'messages_period', (select count(*) from messages where created_at >= f and created_at < t),
    'messages_prev', (select count(*) from messages where created_at >= pf and created_at < f),
    'verified_count', (select count(*) from profiles where is_verified and username is not null),
    'verified_rate', case when onboarded = 0 then 0
      else round((select count(*) from profiles where is_verified and username is not null)::numeric * 100 / onboarded, 1) end,
    'push_active', (select count(distinct user_id) from push_subscriptions),
    'banned_count', (select count(*) from profiles where is_banned),
    'reports_open', (select count(*) from reports where status in ('open','in_review')),
    'series', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', d.day,
        'signups', (select count(*) from profiles p where p.username is not null and p.created_at >= d.day and p.created_at < d.day + 1),
        'posts', (select count(*) from posts p where p.created_at >= d.day and p.created_at < d.day + 1),
        'files', (select count(*) from resources r where r.kind = 'file' and r.created_at >= d.day and r.created_at < d.day + 1),
        'notes', (select count(*) from resources r where r.kind = 'note' and r.created_at >= d.day and r.created_at < d.day + 1),
        'collections', (select count(*) from collections c where c.created_at >= d.day and c.created_at < d.day + 1),
        'messages', (select count(*) from messages m where m.created_at >= d.day and m.created_at < d.day + 1),
        'active', _active_users(d.day::timestamptz, (d.day + 1)::timestamptz)
      ) order by d.day), '[]'::jsonb)
      from (select generate_series(p_from, p_to, interval '1 day')::date as day) d
    ),
    'by_promo', (
      select coalesce(jsonb_agg(jsonb_build_object('promo', promo, 'count', n) order by n desc), '[]'::jsonb)
      from (select coalesce(nullif(trim(promo), ''), 'Sans promo') promo, count(*) n
            from profiles where username is not null group by 1) x
    ),
    'by_subject', (
      select coalesce(jsonb_agg(jsonb_build_object('subject', name, 'code', code, 'color', color, 'count', n) order by n desc), '[]'::jsonb)
      from (select coalesce(s.name, 'Sans matière') name, s.code, s.color, count(*) n
            from collections c left join subjects s on s.id = c.subject_id
            group by s.name, s.code, s.color) x
    ),
    'top_collections', (
      select coalesce(jsonb_agg(x order by x.stars desc, x.files desc), '[]'::jsonb) from (
        select c.id, c.title, c.visibility, p.username owner_username,
          (select count(*) from collection_stars st where st.collection_id = c.id) stars,
          (select count(*) from resources r where r.collection_id = c.id and r.kind = 'file') files
        from collections c join profiles p on p.id = c.owner_id
        order by stars desc, files desc limit 5) x
    ),
    'top_contributors', (
      select coalesce(jsonb_agg(x order by x.score desc), '[]'::jsonb) from (
        select p.id, p.username, p.full_name, p.avatar_url, p.is_verified,
          (select count(*) from resources r join collections c on c.id = r.collection_id
             where c.owner_id = p.id and r.kind = 'file') files,
          (select count(*) from posts po where po.author_id = p.id) posts,
          (select count(*) from resources r join collections c on c.id = r.collection_id
             where c.owner_id = p.id and r.kind = 'file')
          + (select count(*) from posts po where po.author_id = p.id) score
        from profiles p where p.username is not null
        order by score desc limit 5) x where x.score > 0
    ),
    'top_subjects', (
      select coalesce(jsonb_agg(x order by x.files desc), '[]'::jsonb) from (
        select s.id, s.name, s.code, s.color, count(r.id) files
        from subjects s
        join collections c on c.subject_id = s.id
        join resources r on r.collection_id = c.id and r.kind = 'file'
        group by s.id order by files desc limit 5) x
    )
  );
end; $$;

-- ============================================================
-- Utilisateurs
-- ============================================================
create or replace function public.admin_list_users(
  p_search text default null, p_promo text default null, p_role text default null,
  p_verified boolean default null, p_banned boolean default null,
  p_sort text default 'recent', p_limit int default 25, p_offset int default 0)
returns table (
  id uuid, username text, full_name text, avatar_url text, promo text, role text,
  is_verified boolean, is_banned boolean, banned_reason text, email text,
  created_at timestamptz, last_sign_in_at timestamptz, follower_count int,
  collections_count bigint, posts_count bigint, total_count bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform _admin_assert();
  return query
  with base as (
    select p.*, u.email::text as email, u.last_sign_in_at,
      (select count(*) from collections c where c.owner_id = p.id) cc,
      (select count(*) from posts po where po.author_id = p.id) pc
    from profiles p join auth.users u on u.id = p.id
    where (p_search is null or p_search = '' or
           p.username ilike '%' || p_search || '%' or
           p.full_name ilike '%' || p_search || '%' or
           u.email ilike '%' || p_search || '%')
      and (p_promo is null or p_promo = '' or p.promo = p_promo)
      and (p_role is null or p_role = '' or p.role = p_role)
      and (p_verified is null or p.is_verified = p_verified)
      and (p_banned is null or p.is_banned = p_banned)
  )
  select b.id, b.username, b.full_name, b.avatar_url, b.promo, b.role,
    b.is_verified, b.is_banned, b.banned_reason, b.email, b.created_at,
    b.last_sign_in_at, b.follower_count, b.cc, b.pc, count(*) over ()
  from base b
  order by
    case when p_sort = 'followers' then b.follower_count end desc nulls last,
    case when p_sort = 'activity' then b.cc + b.pc end desc nulls last,
    case when p_sort = 'name' then lower(coalesce(b.full_name, b.username)) end asc nulls last,
    case when p_sort = 'oldest' then b.created_at end asc,
    b.created_at desc
  limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
end; $$;

create or replace function public.admin_user_detail(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  perform _admin_assert();
  select jsonb_build_object(
    'profile', to_jsonb(p) || jsonb_build_object(
       'email', u.email, 'last_sign_in_at', u.last_sign_in_at,
       'email_confirmed_at', u.email_confirmed_at, 'banned_until', u.banned_until),
    'counts', jsonb_build_object(
      'collections', (select count(*) from collections c where c.owner_id = p.id),
      'files', (select count(*) from resources r join collections c on c.id = r.collection_id
                 where c.owner_id = p.id and r.kind = 'file'),
      'posts', (select count(*) from posts po where po.author_id = p.id),
      'comments', (select count(*) from comments co where co.author_id = p.id),
      'followers', p.follower_count, 'following', p.following_count,
      'push_devices', (select count(*) from push_subscriptions s where s.user_id = p.id)),
    'collections', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
       select c.id, c.title, c.visibility, c.is_featured, c.created_at,
         (select count(*) from resources r where r.collection_id = c.id and r.kind = 'file') files,
         (select count(*) from collection_stars st where st.collection_id = c.id) stars
       from collections c where c.owner_id = p.id) x),
    'posts', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
       select po.id, po.body, po.created_at, po.like_count, po.comment_count
       from posts po where po.author_id = p.id order by po.created_at desc limit 20) x),
    'followers', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
       select pr.id, pr.username, pr.full_name, pr.avatar_url, pr.is_verified
       from follows f join profiles pr on pr.id = f.follower_id
       where f.following_id = p.id order by f.created_at desc limit 30) x),
    'following', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
       select pr.id, pr.username, pr.full_name, pr.avatar_url, pr.is_verified
       from follows f join profiles pr on pr.id = f.following_id
       where f.follower_id = p.id order by f.created_at desc limit 30) x),
    'reports', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
       select rp.id, rp.target_type, rp.target_id, rp.reason, rp.status, rp.created_at
       from reports rp
       where rp.target_owner_id = p.id or (rp.target_type = 'profile' and rp.target_id = p.id)
       limit 50) x)
  ) into r
  from profiles p join auth.users u on u.id = p.id
  where p.id = p_user;
  if r is null then raise exception 'Compte introuvable.'; end if;
  return r;
end; $$;

create or replace function public.admin_set_verified(p_user uuid, p_value boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform _admin_assert();
  if not exists (select 1 from profiles where id = p_user) then
    raise exception 'Compte introuvable.';
  end if;
  perform set_config('app.admin_rpc', 'on', true);
  update profiles set is_verified = p_value where id = p_user;
  perform _admin_log(case when p_value then 'user.verify' else 'user.unverify' end, 'profile', p_user);
end; $$;

create or replace function public.admin_set_role(p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare old_role text;
begin
  perform _admin_assert(true);
  if p_role not in ('user','admin') then
    raise exception 'Rôle invalide.';
  end if;
  if p_user = auth.uid() then
    raise exception 'Tu ne peux pas changer ton propre rôle.';
  end if;
  select role into old_role from profiles where id = p_user;
  if old_role is null then raise exception 'Compte introuvable.'; end if;
  if old_role = 'superadmin' then
    raise exception 'Impossible de modifier un super-administrateur.';
  end if;
  perform set_config('app.admin_rpc', 'on', true);
  update profiles set role = p_role where id = p_user;
  perform _admin_log('user.set_role', 'profile', p_user,
    jsonb_build_object('from', old_role, 'to', p_role));
end; $$;

create or replace function public.admin_ban_user(p_user uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare t profiles;
begin
  perform _admin_assert();
  t := _admin_guard_user(p_user);
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Indique le motif du bannissement.';
  end if;
  perform set_config('app.admin_rpc', 'on', true);
  update profiles set is_banned = true, banned_reason = trim(p_reason), banned_at = now()
    where id = p_user;
  -- Blocage côté Auth : plus de connexion ni de rafraîchissement de session.
  update auth.users set banned_until = '2999-12-31 00:00:00+00' where id = p_user;
  delete from auth.sessions where user_id = p_user;
  perform _admin_log('user.ban', 'profile', p_user,
    jsonb_build_object('reason', trim(p_reason), 'username', t.username));
end; $$;

create or replace function public.admin_unban_user(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare t profiles;
begin
  perform _admin_assert();
  t := _admin_guard_user(p_user);
  perform set_config('app.admin_rpc', 'on', true);
  update profiles set is_banned = false, banned_reason = null, banned_at = null
    where id = p_user;
  update auth.users set banned_until = null where id = p_user;
  perform _admin_log('user.unban', 'profile', p_user, jsonb_build_object('username', t.username));
end; $$;

create or replace function public.admin_revoke_sessions(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare t profiles;
begin
  perform _admin_assert();
  t := _admin_guard_user(p_user);
  delete from auth.sessions where user_id = p_user;
  perform _admin_log('user.revoke_sessions', 'profile', p_user, jsonb_build_object('username', t.username));
end; $$;

create or replace function public.admin_update_profile(
  p_user uuid, p_full_name text, p_promo text, p_bio text, p_remove_avatar boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare t profiles;
begin
  perform _admin_assert();
  select * into t from profiles where id = p_user;
  if not found then raise exception 'Compte introuvable.'; end if;
  if p_user <> auth.uid() and t.role in ('admin','superadmin') and not is_superadmin() then
    raise exception 'Seul un super-administrateur peut modifier un administrateur.' using errcode = '42501';
  end if;
  perform set_config('app.admin_rpc', 'on', true);
  update profiles set
    full_name = nullif(trim(p_full_name), ''),
    promo = nullif(trim(p_promo), ''),
    bio = nullif(trim(p_bio), ''),
    avatar_url = case when p_remove_avatar then null else avatar_url end
  where id = p_user;
  perform _admin_log('user.edit', 'profile', p_user, jsonb_build_object(
    'username', t.username, 'removed_avatar', p_remove_avatar,
    'before', jsonb_build_object('full_name', t.full_name, 'promo', t.promo, 'bio', t.bio)));
end; $$;

create or replace function public.admin_delete_user(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare t profiles;
begin
  perform _admin_assert();
  t := _admin_guard_user(p_user);
  perform _admin_log('user.delete', 'profile', p_user, jsonb_build_object(
    'username', t.username, 'full_name', t.full_name));
  perform _resolve_reports_for('profile', p_user);
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects where bucket_id = 'avatars' and name like p_user::text || '/%';
  -- cascade : profiles → collections/resources/posts/statuses… (triggers storage)
  delete from auth.users where id = p_user;
end; $$;

-- ============================================================
-- Cours
-- ============================================================
create or replace function public.admin_list_collections(
  p_search text default null, p_subject uuid default null, p_visibility text default null,
  p_featured boolean default null, p_owner uuid default null,
  p_sort text default 'recent', p_limit int default 24, p_offset int default 0)
returns table (
  id uuid, title text, description text, visibility text, is_featured boolean,
  created_at timestamptz, updated_at timestamptz,
  subject_id uuid, subject_name text, subject_code text,
  owner jsonb, files_count bigint, bytes bigint, stars_count bigint, members_count bigint,
  total_count bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform _admin_assert();
  return query
  with base as (
    select c.*, s.name sname, s.code scode,
      jsonb_build_object('id', p.id, 'username', p.username, 'full_name', p.full_name,
        'avatar_url', p.avatar_url, 'is_verified', p.is_verified) own,
      (select count(*) from resources r where r.collection_id = c.id and r.kind = 'file') fc,
      (select coalesce(sum(r.size_bytes), 0)::bigint from resources r where r.collection_id = c.id) bt,
      (select count(*) from collection_stars st where st.collection_id = c.id) sc,
      (select count(*) from collection_members m where m.collection_id = c.id) mc
    from collections c
    join profiles p on p.id = c.owner_id
    left join subjects s on s.id = c.subject_id
    where (p_search is null or p_search = '' or c.title ilike '%' || p_search || '%'
           or p.username ilike '%' || p_search || '%')
      and (p_subject is null or c.subject_id = p_subject)
      and (p_visibility is null or p_visibility = '' or c.visibility = p_visibility)
      and (p_featured is null or c.is_featured = p_featured)
      and (p_owner is null or c.owner_id = p_owner)
  )
  select b.id, b.title, b.description, b.visibility, b.is_featured, b.created_at, b.updated_at,
    b.subject_id, b.sname, b.scode, b.own, b.fc, b.bt, b.sc, b.mc, count(*) over ()
  from base b
  order by
    case when p_sort = 'stars' then b.sc end desc nulls last,
    case when p_sort = 'files' then b.fc end desc nulls last,
    case when p_sort = 'oldest' then b.created_at end asc,
    b.created_at desc
  limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
end; $$;

create or replace function public.admin_set_collection_visibility(p_id uuid, p_visibility text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform _admin_assert();
  if p_visibility not in ('public','private') then raise exception 'Visibilité invalide.'; end if;
  update collections set visibility = p_visibility where id = p_id;
  if not found then raise exception 'Cours introuvable.'; end if;
  perform _admin_log('collection.visibility', 'collection', p_id, jsonb_build_object('to', p_visibility));
end; $$;

create or replace function public.admin_feature_collection(p_id uuid, p_value boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform _admin_assert();
  update collections set is_featured = p_value where id = p_id;
  if not found then raise exception 'Cours introuvable.'; end if;
  perform _admin_log(case when p_value then 'collection.feature' else 'collection.unfeature' end,
    'collection', p_id);
end; $$;

create or replace function public.admin_update_collection(
  p_id uuid, p_title text, p_description text, p_subject_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare old collections;
begin
  perform _admin_assert();
  select * into old from collections where id = p_id;
  if not found then raise exception 'Cours introuvable.'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Le titre est obligatoire.'; end if;
  update collections set title = trim(p_title), description = nullif(trim(p_description), ''),
    subject_id = p_subject_id where id = p_id;
  perform _admin_log('collection.edit', 'collection', p_id, jsonb_build_object(
    'before', jsonb_build_object('title', old.title, 'description', old.description, 'subject_id', old.subject_id)));
end; $$;

create or replace function public.admin_delete_collection(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare old collections;
begin
  perform _admin_assert();
  select * into old from collections where id = p_id;
  if not found then raise exception 'Cours introuvable.'; end if;
  perform _admin_log('collection.delete', 'collection', p_id, jsonb_build_object(
    'title', old.title, 'owner_id', old.owner_id));
  perform _resolve_reports_for('collection', p_id);
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from collections where id = p_id; -- cascade resources → trigger storage
end; $$;

create or replace function public.admin_delete_resource(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare old resources;
begin
  perform _admin_assert();
  select * into old from resources where id = p_id;
  if not found then raise exception 'Fichier introuvable.'; end if;
  perform _admin_log('resource.delete', 'resource', p_id, jsonb_build_object(
    'name', old.name, 'kind', old.kind, 'collection_id', old.collection_id));
  perform _resolve_reports_for('resource', p_id);
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from resources where id = p_id;
end; $$;

-- ============================================================
-- Publications, commentaires, statuts
-- ============================================================
create or replace function public.admin_list_posts(
  p_search text default null, p_sort text default 'recent',
  p_limit int default 20, p_offset int default 0)
returns table (
  id uuid, body text, created_at timestamptz, like_count int, comment_count int,
  collection_id uuid, author jsonb, media jsonb, reports_open bigint, total_count bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform _admin_assert();
  return query
  with base as (
    select po.*,
      jsonb_build_object('id', p.id, 'username', p.username, 'full_name', p.full_name,
        'avatar_url', p.avatar_url, 'is_verified', p.is_verified) au,
      (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'storage_path', m.storage_path, 'kind', m.kind)), '[]'::jsonb)
         from post_media m where m.post_id = po.id) md,
      (select count(*) from reports r where r.target_type = 'post' and r.target_id = po.id
         and r.status in ('open','in_review')) ro
    from posts po join profiles p on p.id = po.author_id
    where p_search is null or p_search = '' or po.body ilike '%' || p_search || '%'
       or p.username ilike '%' || p_search || '%'
  )
  select b.id, b.body, b.created_at, b.like_count, b.comment_count, b.collection_id,
    b.au, b.md, b.ro, count(*) over ()
  from base b
  order by
    case when p_sort = 'likes' then b.like_count end desc nulls last,
    case when p_sort = 'comments' then b.comment_count end desc nulls last,
    case when p_sort = 'reports' then b.ro end desc nulls last,
    b.created_at desc
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end; $$;

create or replace function public.admin_delete_post(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare old posts;
begin
  perform _admin_assert();
  select * into old from posts where id = p_id;
  if not found then raise exception 'Publication introuvable.'; end if;
  perform _admin_log('post.delete', 'post', p_id, jsonb_build_object(
    'author_id', old.author_id, 'body', left(old.body, 280)));
  perform _resolve_reports_for('post', p_id);
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from posts where id = p_id;
end; $$;

create or replace function public.admin_delete_comment(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare old comments;
begin
  perform _admin_assert();
  select * into old from comments where id = p_id;
  if not found then raise exception 'Commentaire introuvable.'; end if;
  perform _admin_log('comment.delete', 'comment', p_id, jsonb_build_object(
    'author_id', old.author_id, 'post_id', old.post_id, 'body', left(old.body, 280)));
  perform _resolve_reports_for('comment', p_id);
  delete from comments where id = p_id;
end; $$;

create or replace function public.admin_list_statuses(p_active_only boolean default true)
returns table (
  id uuid, caption text, background text, media_path text,
  created_at timestamptz, expires_at timestamptz, author jsonb,
  views bigint, reports_open bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform _admin_assert();
  return query
  select s.id, s.caption, s.background, s.media_path, s.created_at, s.expires_at,
    jsonb_build_object('id', p.id, 'username', p.username, 'full_name', p.full_name,
      'avatar_url', p.avatar_url, 'is_verified', p.is_verified),
    (select count(*) from status_views v where v.status_id = s.id),
    (select count(*) from reports r where r.target_type = 'status' and r.target_id = s.id
       and r.status in ('open','in_review'))
  from statuses s join profiles p on p.id = s.author_id
  where not p_active_only or s.expires_at > now()
  order by s.created_at desc
  limit 200;
end; $$;

create or replace function public.admin_delete_status(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare old statuses;
begin
  perform _admin_assert();
  select * into old from statuses where id = p_id;
  if not found then raise exception 'Statut introuvable.'; end if;
  perform _admin_log('status.delete', 'status', p_id, jsonb_build_object(
    'author_id', old.author_id, 'caption', old.caption));
  perform _resolve_reports_for('status', p_id);
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from statuses where id = p_id;
end; $$;

-- ============================================================
-- Signalements
-- ============================================================
-- Côté app : n'importe quel membre (non banni) signale un contenu.
create or replace function public.report_content(
  p_type text, p_id uuid, p_reason text, p_details text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare owner uuid; rid uuid; conv uuid;
begin
  if auth.uid() is null then raise exception 'Non authentifié'; end if;
  if is_banned_user() then raise exception 'Ton compte est suspendu.'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Choisis un motif.'; end if;
  if (select count(*) from reports where reporter_id = auth.uid()
        and created_at > now() - interval '24 hours') >= 20 then
    raise exception 'Trop de signalements aujourd’hui. Réessaie demain.';
  end if;

  case p_type
    when 'post' then select author_id into owner from posts where id = p_id;
    when 'comment' then select author_id into owner from comments where id = p_id;
    when 'collection' then
      select owner_id into owner from collections where id = p_id and can_view_collection(id);
    when 'resource' then
      select c.owner_id into owner from resources r join collections c on c.id = r.collection_id
        where r.id = p_id and can_view_collection(c.id);
    when 'profile' then select id into owner from profiles where id = p_id;
    when 'status' then select author_id into owner from statuses where id = p_id;
    when 'message' then
      select sender_id, conversation_id into owner, conv from messages where id = p_id;
      if conv is null or not is_conversation_member(conv) then owner := null; end if;
    else raise exception 'Type de contenu invalide.';
  end case;

  if owner is null then raise exception 'Contenu introuvable.'; end if;
  if owner = auth.uid() then raise exception 'Tu ne peux pas signaler ton propre contenu.'; end if;

  insert into reports(reporter_id, target_type, target_id, target_owner_id, reason, details)
  values (auth.uid(), p_type, p_id, owner, trim(p_reason), nullif(trim(p_details), ''))
  on conflict (reporter_id, target_type, target_id) where status in ('open','in_review')
  do update set reason = excluded.reason, details = excluded.details
  returning id into rid;
  return rid;
end; $$;

create or replace function public.admin_list_reports(
  p_status text default null, p_type text default null,
  p_limit int default 30, p_offset int default 0)
returns table (
  id uuid, target_type text, target_id uuid, reason text, details text, status text,
  created_at timestamptz, handled_at timestamptz,
  reporter jsonb, target_owner jsonb, handler jsonb, preview jsonb,
  same_target_count bigint, total_count bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform _admin_assert();
  return query
  select r.id, r.target_type, r.target_id, r.reason, r.details, r.status,
    r.created_at, r.handled_at,
    (select jsonb_build_object('id', p.id, 'username', p.username, 'full_name', p.full_name, 'avatar_url', p.avatar_url)
       from profiles p where p.id = r.reporter_id),
    (select jsonb_build_object('id', p.id, 'username', p.username, 'full_name', p.full_name,
        'avatar_url', p.avatar_url, 'is_banned', p.is_banned, 'role', p.role)
       from profiles p where p.id = r.target_owner_id),
    (select jsonb_build_object('id', p.id, 'username', p.username) from profiles p where p.id = r.handled_by),
    case r.target_type
      when 'post' then (select jsonb_build_object('exists', true, 'body', left(x.body, 400),
          'media', (select coalesce(jsonb_agg(m.storage_path), '[]'::jsonb) from post_media m where m.post_id = x.id))
          from posts x where x.id = r.target_id)
      when 'comment' then (select jsonb_build_object('exists', true, 'body', left(x.body, 400), 'post_id', x.post_id)
          from comments x where x.id = r.target_id)
      when 'collection' then (select jsonb_build_object('exists', true, 'title', x.title, 'visibility', x.visibility)
          from collections x where x.id = r.target_id)
      when 'resource' then (select jsonb_build_object('exists', true, 'name', x.name, 'kind', x.kind,
          'collection_id', x.collection_id) from resources x where x.id = r.target_id)
      when 'profile' then (select jsonb_build_object('exists', true, 'username', x.username,
          'full_name', x.full_name, 'bio', x.bio, 'avatar_url', x.avatar_url) from profiles x where x.id = r.target_id)
      when 'status' then (select jsonb_build_object('exists', true, 'caption', x.caption,
          'media_path', x.media_path, 'background', x.background) from statuses x where x.id = r.target_id)
      -- Messages privés : jamais en aperçu ; lecture ciblée via admin_report_message.
      when 'message' then (select jsonb_build_object('exists', true, 'private', true)
          from messages x where x.id = r.target_id)
    end,
    (select count(*) from reports r2 where r2.target_type = r.target_type and r2.target_id = r.target_id),
    count(*) over ()
  from reports r
  where (p_status is null or p_status = '' or r.status = p_status)
    and (p_type is null or p_type = '' or r.target_type = p_type)
  order by (r.status in ('open','in_review')) desc, r.created_at desc
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end; $$;

-- Lecture d'un message privé UNIQUEMENT s'il fait l'objet d'un signalement.
-- Seul le message signalé est renvoyé (pas le fil). Journalisé.
create or replace function public.admin_report_message(p_report uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare rep reports; res jsonb;
begin
  perform _admin_assert();
  select * into rep from reports where id = p_report;
  if not found or rep.target_type <> 'message' then
    raise exception 'Signalement introuvable.';
  end if;
  select jsonb_build_object('id', m.id, 'body', m.body, 'created_at', m.created_at,
    'has_attachment', (m.status_id is not null or m.resource_id is not null),
    'sender', jsonb_build_object('id', p.id, 'username', p.username, 'full_name', p.full_name))
  into res
  from messages m left join profiles p on p.id = m.sender_id
  where m.id = rep.target_id;
  perform _admin_log('report.read_message', 'report', p_report,
    jsonb_build_object('message_id', rep.target_id));
  return res;
end; $$;

-- Suppression d'un message privé signalé (seul le message visé).
create or replace function public.admin_delete_reported_message(p_report uuid)
returns void language plpgsql security definer set search_path = public as $$
declare rep reports;
begin
  perform _admin_assert();
  select * into rep from reports where id = p_report;
  if not found or rep.target_type <> 'message' then
    raise exception 'Signalement introuvable.';
  end if;
  delete from messages where id = rep.target_id;
  perform _resolve_reports_for('message', rep.target_id);
  perform _admin_log('message.delete', 'message', rep.target_id, jsonb_build_object('report_id', p_report));
end; $$;

create or replace function public.admin_resolve_report(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform _admin_assert();
  if p_status not in ('open','in_review','resolved','rejected') then
    raise exception 'Statut invalide.';
  end if;
  update reports set status = p_status,
    handled_by = case when p_status = 'open' then null else auth.uid() end,
    handled_at = case when p_status = 'open' then null else now() end
  where id = p_id;
  if not found then raise exception 'Signalement introuvable.'; end if;
  perform _admin_log('report.' || p_status, 'report', p_id);
end; $$;

-- ============================================================
-- Matières
-- ============================================================
create or replace function public.admin_upsert_subject(
  p_id uuid, p_code text, p_name text, p_color text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  perform _admin_assert();
  if coalesce(trim(p_name), '') = '' then raise exception 'Le nom est obligatoire.'; end if;
  if p_id is null then
    insert into subjects(name, code, color)
    values (trim(p_name), nullif(upper(trim(p_code)), ''), nullif(trim(p_color), ''))
    returning id into rid;
    perform _admin_log('subject.create', 'subject', rid, jsonb_build_object('name', trim(p_name)));
  else
    update subjects set name = trim(p_name), code = nullif(upper(trim(p_code)), ''),
      color = nullif(trim(p_color), '') where id = p_id returning id into rid;
    if rid is null then raise exception 'Matière introuvable.'; end if;
    perform _admin_log('subject.edit', 'subject', rid, jsonb_build_object('name', trim(p_name)));
  end if;
  return rid;
end; $$;

create or replace function public.admin_delete_subject(p_id uuid, p_reassign_to uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare n bigint; nm text;
begin
  perform _admin_assert();
  select name into nm from subjects where id = p_id;
  if nm is null then raise exception 'Matière introuvable.'; end if;
  select count(*) into n from collections where subject_id = p_id;
  if n > 0 then
    if p_reassign_to is null then
      raise exception 'Matière utilisée par % cours : choisis une matière de remplacement.', n;
    end if;
    if p_reassign_to = p_id or not exists (select 1 from subjects where id = p_reassign_to) then
      raise exception 'Matière de remplacement invalide.';
    end if;
    update collections set subject_id = p_reassign_to where subject_id = p_id;
  end if;
  delete from subjects where id = p_id;
  perform _admin_log('subject.delete', 'subject', p_id, jsonb_build_object(
    'name', nm, 'reassigned', n, 'reassign_to', p_reassign_to));
end; $$;

-- ============================================================
-- Annonces (notifications in-app + Web Push via trigger existant)
-- ============================================================
create or replace function public.admin_broadcast(
  p_title text, p_body text, p_audience text default 'all', p_promo text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare aid uuid; n int;
begin
  perform _admin_assert();
  if coalesce(trim(p_title), '') = '' then raise exception 'Le titre est obligatoire.'; end if;
  if p_audience not in ('all','promo') then raise exception 'Audience invalide.'; end if;
  if p_audience = 'promo' and coalesce(trim(p_promo), '') = '' then
    raise exception 'Choisis la promo destinataire.';
  end if;

  insert into announcements(author_id, title, body, audience, promo)
  values (auth.uid(), trim(p_title), nullif(trim(p_body), ''), p_audience,
          case when p_audience = 'promo' then trim(p_promo) end)
  returning id into aid;

  insert into notifications(user_id, actor_id, type, announcement_id)
  select p.id, auth.uid(), 'announcement', aid
  from profiles p
  where p.username is not null and not p.is_banned and p.id <> auth.uid()
    and (p_audience = 'all' or p.promo = trim(p_promo));
  get diagnostics n = row_count;

  update announcements set sent_count = n where id = aid;
  perform _admin_log('announcement.send', 'announcement', aid, jsonb_build_object(
    'title', trim(p_title), 'audience', p_audience, 'promo', p_promo, 'sent', n));
  return jsonb_build_object('id', aid, 'sent_count', n);
end; $$;

-- ============================================================
-- Paramètres
-- ============================================================
create or replace function public.admin_set_setting(p_key text, p_value jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare old jsonb;
begin
  perform _admin_assert();
  if p_key not in ('feature_statuses','feature_messaging','feature_posts','signup_email_domain') then
    raise exception 'Paramètre inconnu.';
  end if;
  select value into old from app_settings where key = p_key;
  insert into app_settings(key, value, updated_by, updated_at)
  values (p_key, p_value, auth.uid(), now())
  on conflict (key) do update set value = excluded.value,
    updated_by = excluded.updated_by, updated_at = now();
  perform _admin_log('settings.update', 'setting', null, jsonb_build_object(
    'key', p_key, 'from', old, 'to', p_value));
end; $$;

-- ============================================================
-- Droits d'exécution
-- ============================================================
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure sig, p.proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and (p.proname like 'admin\_%' or p.proname like '\_admin\_%'
           or p.proname in ('_resolve_reports_for','_active_users','report_content'))
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.proname like 'admin\_%' or f.proname = 'report_content' then
      execute format('grant execute on function %s to authenticated', f.sig);
    else
      execute format('revoke execute on function %s from authenticated', f.sig);
    end if;
  end loop;
end $$;
