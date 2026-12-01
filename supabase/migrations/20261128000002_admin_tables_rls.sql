-- ============================================================
-- Admin — tables (signalements, audit, annonces, paramètres) + RLS
-- ============================================================

-- ---------- Signalements ----------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles(id) on delete set null,
  target_type text not null
    check (target_type in ('post','comment','collection','resource','profile','status','message')),
  target_id uuid not null,
  target_owner_id uuid references public.profiles(id) on delete set null,
  reason text not null check (char_length(reason) between 2 and 60),
  details text check (details is null or char_length(details) <= 1000),
  status text not null default 'open'
    check (status in ('open','in_review','resolved','rejected')),
  handled_by uuid references public.profiles(id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists reports_status_idx on public.reports(status, created_at desc);
create index if not exists reports_target_idx on public.reports(target_type, target_id);
-- Un même membre ne peut avoir qu'un signalement en cours par contenu.
create unique index if not exists reports_one_open_per_reporter
  on public.reports(reporter_id, target_type, target_id)
  where status in ('open','in_review');

alter table public.reports enable row level security;
create policy reports_select_own_or_admin on public.reports
  for select to authenticated using (reporter_id = auth.uid() or public.is_admin());
create policy reports_update_admin on public.reports
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy reports_delete_admin on public.reports
  for delete to authenticated using (public.is_admin());
-- (insertion via la RPC report_content uniquement)

-- ---------- Journal d'audit ----------
create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_type text,
  target_id uuid,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_log_created_idx on public.admin_audit_log(created_at desc);
alter table public.admin_audit_log enable row level security;
create policy audit_select_admin on public.admin_audit_log
  for select to authenticated using (public.is_admin());
-- (insertion uniquement par les RPC security definer)

-- ---------- Annonces ----------
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references public.profiles(id) on delete set null,
  title text not null check (char_length(title) between 2 and 120),
  body text check (body is null or char_length(body) <= 2000),
  audience text not null default 'all' check (audience in ('all','promo')),
  promo text,
  sent_count int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.announcements enable row level security;
-- Les membres lisent les annonces (affichage in-app de la notification).
create policy announcements_select_auth on public.announcements
  for select to authenticated using (true);

-- Notifications : nouveau type + lien vers l'annonce
alter table public.notifications
  add column if not exists announcement_id uuid
    references public.announcements(id) on delete cascade;
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('follow','like','comment','collection_invite','collection_change','announcement'));

-- ---------- Paramètres applicatifs ----------
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
create policy app_settings_select_all on public.app_settings
  for select to anon, authenticated using (true);
insert into public.app_settings(key, value) values
  ('feature_statuses', 'true'::jsonb),
  ('feature_messaging', 'true'::jsonb),
  ('feature_posts', 'true'::jsonb),
  ('signup_email_domain', '""'::jsonb)
on conflict (key) do nothing;

-- ---------- Colonnes optionnelles ----------
alter table public.collections
  add column if not exists is_featured boolean not null default false;
alter table public.subjects
  add column if not exists color text;

-- ---------- Index stats ----------
create index if not exists profiles_created_idx on public.profiles(created_at);
create index if not exists posts_created_idx on public.posts(created_at);
create index if not exists resources_created_idx on public.resources(created_at);
create index if not exists messages_created_idx on public.messages(created_at);
create index if not exists collections_created_idx on public.collections(created_at);
create index if not exists comments_created_idx on public.comments(created_at);

-- ============================================================
-- RLS admin (s'ajoutent aux policies existantes, en OR)
-- Pas d'accès admin global à messages / conversation_members (vie privée).
-- ============================================================
create policy admin_select on public.collections for select to authenticated using (public.is_admin());
create policy admin_update on public.collections for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_delete on public.collections for delete to authenticated using (public.is_admin());

create policy admin_select on public.resources for select to authenticated using (public.is_admin());
create policy admin_delete on public.resources for delete to authenticated using (public.is_admin());

create policy admin_update on public.profiles for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy admin_delete on public.posts for delete to authenticated using (public.is_admin());
create policy admin_delete on public.comments for delete to authenticated using (public.is_admin());
create policy admin_delete on public.post_media for delete to authenticated using (public.is_admin());

create policy admin_select on public.statuses for select to authenticated using (public.is_admin());
create policy admin_delete on public.statuses for delete to authenticated using (public.is_admin());

create policy admin_update on public.subjects for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_delete on public.subjects for delete to authenticated using (public.is_admin());

create policy admin_select on public.feedback for select to authenticated using (public.is_admin());

-- Lecture admin des fichiers privés (aperçu / zip en modération)
create policy resources_read_admin on storage.objects
  for select to authenticated using (bucket_id = 'resources' and public.is_admin());
