-- ============================================================
-- Admin — avis des membres (table feedback existante)
-- ============================================================
alter table public.feedback
  add column if not exists status text not null default 'new'
    check (status in ('new','read','done')),
  add column if not exists admin_note text,
  add column if not exists handled_by uuid references public.profiles(id) on delete set null,
  add column if not exists handled_at timestamptz;
create index if not exists feedback_status_idx on public.feedback(status, created_at desc);

-- feedback.user_id pointe vers auth.users : la jointure profil + email se fait ici.
create or replace function public.admin_list_feedback(
  p_status text default null, p_category text default null, p_search text default null,
  p_limit int default 30, p_offset int default 0)
returns table (
  id uuid, category text, message text, status text, admin_note text,
  created_at timestamptz, handled_at timestamptz,
  author jsonb, handler jsonb, total_count bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform _admin_assert();
  return query
  select f.id, f.category, f.message, f.status, f.admin_note, f.created_at, f.handled_at,
    case when f.user_id is null then null else
      jsonb_build_object('id', p.id, 'username', p.username, 'full_name', p.full_name,
        'avatar_url', p.avatar_url, 'is_verified', p.is_verified, 'promo', p.promo,
        'email', u.email) end,
    (select jsonb_build_object('id', h.id, 'username', h.username) from profiles h where h.id = f.handled_by),
    count(*) over ()
  from feedback f
  left join profiles p on p.id = f.user_id
  left join auth.users u on u.id = f.user_id
  where (p_status is null or p_status = '' or f.status = p_status)
    and (p_category is null or p_category = '' or f.category = p_category)
    and (p_search is null or p_search = '' or f.message ilike '%' || p_search || '%'
         or p.username ilike '%' || p_search || '%')
  order by f.created_at desc
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end; $$;

create or replace function public.admin_set_feedback_status(
  p_id uuid, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform _admin_assert();
  if p_status not in ('new','read','done') then raise exception 'Statut invalide.'; end if;
  update feedback set status = p_status,
    admin_note = coalesce(nullif(trim(p_note), ''), admin_note),
    handled_by = case when p_status = 'new' then null else auth.uid() end,
    handled_at = case when p_status = 'new' then null else now() end
  where id = p_id;
  if not found then raise exception 'Avis introuvable.'; end if;
  perform _admin_log('feedback.' || p_status, 'feedback', p_id,
    case when nullif(trim(p_note), '') is null then '{}'::jsonb
         else jsonb_build_object('note', trim(p_note)) end);
end; $$;

create or replace function public.admin_delete_feedback(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare old feedback;
begin
  perform _admin_assert();
  select * into old from feedback where id = p_id;
  if not found then raise exception 'Avis introuvable.'; end if;
  delete from feedback where id = p_id;
  perform _admin_log('feedback.delete', 'feedback', p_id, jsonb_build_object(
    'category', old.category, 'message', left(old.message, 280)));
end; $$;

revoke execute on function public.admin_list_feedback(text, text, text, int, int) from public, anon;
revoke execute on function public.admin_set_feedback_status(uuid, text, text) from public, anon;
revoke execute on function public.admin_delete_feedback(uuid) from public, anon;
grant execute on function public.admin_list_feedback(text, text, text, int, int) to authenticated;
grant execute on function public.admin_set_feedback_status(uuid, text, text) to authenticated;
grant execute on function public.admin_delete_feedback(uuid) to authenticated;
