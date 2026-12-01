revoke all on public.reports, public.admin_audit_log, public.announcements from anon;
revoke insert, update, delete on public.reports, public.admin_audit_log, public.announcements, public.app_settings from authenticated;
grant update on public.reports to authenticated;
