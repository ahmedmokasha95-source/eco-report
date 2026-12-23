-- ==========================================================================
-- Balagh (eco-report) — 01: الجداول والصلاحيات الأساسية
-- ==========================================================================
-- شغّل الملف ده في مشروع Supabase جديد: Dashboard > SQL Editor > New query > Run.
-- آمن لو اتشغّل أكتر من مرة: بيضيف اللي ناقص بس، ومش بيمسح أي بيانات.
--
-- اللي بيعمله: جدول المصانع، جدول البلاغات (بكل الأعمدة اللي التطبيق والويب
-- بيستخدموها)، جدول الحسابات، ترقيم البلاغات لكل مصنع، وسياسات RLS.
--
-- ملاحظة مهمة: سياسات RLS هنا مكتوبة على اللي التطبيق والويب محتاجينه فعلاً.
-- النسخة الأصلية في المشروع القديم اتعملت من لوحة Supabase ومش موجودة في
-- المستودع، فلو المشروع القديم رجع، قارن السياسات دي باللي عنده.
-- ==========================================================================

-- ---------------------------------------------------------------- factories
create table if not exists public.factories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  logo_url   text,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ reports
create table if not exists public.reports (
  id                text primary key,
  report_no         bigint generated always as identity,
  factory_no        bigint,
  factory_id        uuid references public.factories(id) on delete set null,
  created_at        timestamptz not null default now(),
  location          text not null default '',
  type              text not null default '',
  responsibility    text not null default '',
  severity          text not null default 'Medium',
  description       text not null default '',
  impacts           text[] not null default '{}',
  reporter          text not null default '',
  status            text not null default 'Open',
  corrective_action text not null default '',
  due_date          timestamptz,
  closed_at         timestamptz,
  lat               double precision,
  lng               double precision,
  image_url         text,
  closed_image_url  text,
  submitted_via     text default 'app',
  updated_at        timestamptz not null default now()
);

create index if not exists reports_created_at_idx on public.reports (created_at desc);
create index if not exists reports_factory_idx    on public.reports (factory_id, factory_no);
create index if not exists reports_status_idx     on public.reports (status);

-- ترقيم البلاغات لكل مصنع لوحده (BMIC #1، #2، ... ومصنع تاني يبدأ من #1)
create or replace function public.reports_set_factory_no()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.factory_no is null then
    -- قفل قصير على المصنع علشان رقمين ما ياخدوش نفس الرقم لو اتبعتوا في نفس اللحظة
    perform pg_advisory_xact_lock(hashtext(coalesce(new.factory_id::text, 'none')));
    select coalesce(max(factory_no), 0) + 1
      into new.factory_no
      from public.reports
     where factory_id is not distinct from new.factory_id;
  end if;
  return new;
end;
$$;

drop trigger if exists reports_factory_no_trg on public.reports;
create trigger reports_factory_no_trg
  before insert on public.reports
  for each row execute function public.reports_set_factory_no();

-- ----------------------------------------------------------------- profiles
-- حساب واحد لكل مستخدم في auth.users. اسم الدخول = username + '@' + userDomain
-- (eco.local)، يعني admin@eco.local.
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  username   text unique not null,
  full_name  text not null default '',
  role       text not null default 'reporter',   -- admin | reporter
  factory_id uuid references public.factories(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------- RLS
alter table public.factories enable row level security;
alter table public.reports   enable row level security;
alter table public.profiles  enable row level security;

-- المصانع: الكل يقرأ (صفحة التقديم العامة بتعرضها قبل الدخول)
drop policy if exists factories_read on public.factories;
create policy factories_read on public.factories
  for select to anon, authenticated using (true);

-- البلاغات: نفس شكل النسخة الأصلية (التطبيق والويب بيقروا ويكتبوا بالمفتاح العام)
drop policy if exists reports_read on public.reports;
create policy reports_read on public.reports
  for select to anon, authenticated using (true);

drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports
  for insert to anon, authenticated with check (true);

drop policy if exists reports_update on public.reports;
create policy reports_update on public.reports
  for update to anon, authenticated using (true) with check (true);

-- الحسابات: كل واحد يقرأ حسابه، والأدمن يقرأ الكل
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin');
$$;

drop policy if exists profiles_read_own on public.profiles;
create policy profiles_read_own on public.profiles
  for select to authenticated using (id = auth.uid());

drop policy if exists profiles_admin_read on public.profiles;
create policy profiles_admin_read on public.profiles
  for select to authenticated using (public.is_admin());

-- ------------------------------------------------------------------- grants
grant usage on schema public to anon, authenticated;
grant select                         on public.factories to anon, authenticated;
grant select, insert, update         on public.reports   to anon, authenticated;
grant select                         on public.profiles  to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.reports_set_factory_no() to anon, authenticated;

-- خلص. المفروض تشوف "Success. No rows returned".
