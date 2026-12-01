-- ============================================================
-- Admin — socle : rôle, suspension, helpers, garde-fous
-- ============================================================

alter table public.profiles
  add column if not exists role text not null default 'user'
    check (role in ('user','admin','superadmin')),
  add column if not exists is_banned boolean not null default false,
  add column if not exists banned_reason text,
  add column if not exists banned_at timestamptz;

create or replace function public.is_admin(uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles where id = uid and role in ('admin','superadmin')
  );
$$;

create or replace function public.is_superadmin(uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = uid and role = 'superadmin');
$$;

create or replace function public.is_banned_user(uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_banned from profiles where id = uid), false);
$$;

revoke execute on function public.is_admin(uuid) from public, anon;
revoke execute on function public.is_superadmin(uuid) from public, anon;
revoke execute on function public.is_banned_user(uuid) from public, anon;
grant execute on function public.is_admin(uuid) to authenticated;
grant execute on function public.is_superadmin(uuid) to authenticated;
grant execute on function public.is_banned_user(uuid) to authenticated;

-- ------------------------------------------------------------
-- Garde-fou : un utilisateur ne peut PAS modifier lui-même les colonnes
-- privilégiées (rôle, bannissement, certification) via la policy
-- profiles_update_own. Seules les RPC admin (flag transaction-local
-- app.admin_rpc) ou le rôle service/SQL (auth.uid() null) le peuvent.
-- ------------------------------------------------------------
create or replace function public.protect_profile_privileged()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('app.admin_rpc', true), '') = 'on' then
    return new;
  end if;
  if auth.uid() is null then
    return new; -- service_role / éditeur SQL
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

  -- Un admin (non super) ne modère pas le profil d'un autre admin.
  -- (seulement sur les champs éditables : les compteurs mis à jour par
  -- triggers — follower_count… — restent libres)
  if old.id <> auth.uid() and old.role in ('admin','superadmin')
     and not is_superadmin()
     and (new.username, new.full_name, new.bio, new.promo, new.avatar_url)
         is distinct from (old.username, old.full_name, old.bio, old.promo, old.avatar_url) then
    raise exception 'Impossible de modifier le profil d’un autre administrateur.'
      using errcode = '42501';
  end if;

  return new;
end; $$;

drop trigger if exists trg_protect_profile_privileged on public.profiles;
create trigger trg_protect_profile_privileged
  before update on public.profiles
  for each row execute function public.protect_profile_privileged();

-- ------------------------------------------------------------
-- Bannis : interdiction de créer du contenu (policies RESTRICTIVE,
-- combinées en AND avec les policies existantes).
-- ------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['posts','comments','collections','resources','messages','statuses','likes','follows']
  loop
    execute format('drop policy if exists "not_banned_insert" on public.%I', t);
    execute format(
      'create policy "not_banned_insert" on public.%I as restrictive for insert to authenticated with check (not public.is_banned_user())',
      t);
  end loop;
end $$;

-- Correctif en passant : delete_my_account supprimait les avatars sans le
-- flag storage.allow_delete_query (bloqué par storage.protect_delete).
create or replace function public.delete_my_account()
returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Non authentifié';
  end if;
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects
    where bucket_id = 'avatars' and name like uid::text || '/%';
  delete from auth.users where id = uid;
end; $$;
