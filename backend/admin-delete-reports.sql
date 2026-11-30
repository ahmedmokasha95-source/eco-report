-- Balagh: let admins delete any report (from the app). Safe to run more than once.
-- Run in: Supabase dashboard > SQL Editor > New query > paste > Run.
drop policy if exists "admins delete reports" on public.reports;
create policy "admins delete reports" on public.reports
  for delete to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
-- Admins also need to remove the report's photos, otherwise they stay as orphans (optional, harmless).
