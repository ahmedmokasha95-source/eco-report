alter table public.reports add column if not exists created_by uuid default auth.uid();
