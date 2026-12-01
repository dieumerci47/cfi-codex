-- Certification d'un compte : notification dans l'app + email.
-- (Déclencheurs déjà appliqués en prod ; ce fichier les versionne.)

-- 1) Nouveau type de notification.
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('follow','like','comment','collection_invite','collection_change','announcement','verified'));

-- 2) Notification dans l'app. L'acteur est la personne elle-même : la cloche,
--    la page Notifications et le push affichent ainsi son nom, son avatar et
--    son badge sans cas particulier côté front.
create or replace function public.notify_app_on_verified()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications(user_id, actor_id, type)
  values (new.id, new.id, 'verified');
  return new;
end;
$$;

revoke execute on function public.notify_app_on_verified() from public, anon, authenticated;

drop trigger if exists trg_notify_app_on_verified on public.profiles;
create trigger trg_notify_app_on_verified
  after update of is_verified on public.profiles
  for each row
  when (new.is_verified = true and old.is_verified is distinct from true)
  execute function public.notify_app_on_verified();

-- 3) Email (Edge Function notify-verified, secret dans le Vault).
create or replace function private.notify_email_on_verified()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
begin
  select decrypted_secret into v_secret
  from vault.decrypted_secrets where name = 'notify_verified_secret';

  perform net.http_post(
    url := 'https://emkzxujdulnmzkqzmbfa.supabase.co/functions/v1/notify-verified',
    headers := jsonb_build_object('Content-Type','application/json','x-webhook-secret', v_secret),
    body := jsonb_build_object('profile_id', new.id)
  );
  return new;
end;
$$;

drop trigger if exists trg_notify_email_on_verified on public.profiles;
create trigger trg_notify_email_on_verified
  after update of is_verified on public.profiles
  for each row
  when (new.is_verified = true and old.is_verified is distinct from true)
  execute function private.notify_email_on_verified();
