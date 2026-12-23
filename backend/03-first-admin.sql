-- ==========================================================================
-- Balagh (eco-report) — 03: أول حساب أدمن
-- ==========================================================================
-- الخطوة اللي قبل الملف ده: اعمل المستخدم نفسه من
-- Authentication > Users > Add user، بالإيميل <الاسم>@eco.local،
-- وعلّم "Auto Confirm User".
--
-- بعدها بدّل admin و "اسم المسؤول" تحت، وشغّل الملف في SQL Editor.
-- آمن لو اتشغّل أكتر من مرة (upsert على نفس الحساب).
-- ==========================================================================

-- 1) نتأكد إن الحساب موجود ومتفعّل
select id, email, email_confirmed_at
  from auth.users
 where email = 'admin@eco.local';

-- 2) نضيف صف الحساب في profiles بصلاحية أدمن
insert into public.profiles (id, username, full_name, role)
select u.id, 'admin', 'اسم المسؤول', 'admin'
  from auth.users u
 where u.email = 'admin@eco.local'
on conflict (id) do update
   set username  = excluded.username,
       full_name = excluded.full_name,
       role      = 'admin';

-- 3) للتأكد
select p.username, p.full_name, p.role, u.email
  from public.profiles p
  join auth.users u on u.id = p.id
 where p.role = 'admin';
