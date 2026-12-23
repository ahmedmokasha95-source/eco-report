-- ==========================================================================
-- Balagh (eco-report) — 02: مخزن الصور report-photos
-- ==========================================================================
-- شغّله بعد 01-schema.sql في نفس مشروع Supabase (SQL Editor).
-- آمن لو اتشغّل أكتر من مرة.
--
-- اللي بيعمله: ينشئ المخزن، يخليه عام (الصور بتفتح بلينك مباشر)، يسمح
-- بالقراءة للكل، وبالرفع من التطبيق ومن صفحة التقديم العامة.
-- ==========================================================================

-- 1) المخزن نفسه: عام، بحد أقصى 10 ميجا للصورة
insert into storage.buckets (id, name, public)
values ('report-photos', 'report-photos', true)
on conflict (id) do update set public = true;

update storage.buckets
   set file_size_limit = 10485760
 where id = 'report-photos'
   and (file_size_limit is null or file_size_limit > 10485760);

-- 2) قراءة الصور: الكل (الصور بتظهر في التطبيق والويب بلينك عام)
drop policy if exists photos_read on storage.objects;
create policy photos_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'report-photos');

-- 3) رفع الصور من التطبيق (المستخدم مسجل دخول)
drop policy if exists photos_insert on storage.objects;
create policy photos_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'report-photos');

-- 4) رفع الصور من صفحة التقديم العامة: أسماء بتبدأ بـ web_ بس
--    (ده نفس اللي في anonymous-submission.sql، مكرر هنا علشان الترتيب يبقى واضح)
drop policy if exists "web anon photo upload" on storage.objects;
create policy "web anon photo upload" on storage.objects
  for insert to anon
  with check (
    bucket_id = 'report-photos'
    and name like 'web\_%'
    and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
  );

-- 5) تعديل/مسح الصور: للمسجلين بس (التطبيق بيستبدل صورة بعد المعالجة)
drop policy if exists photos_update on storage.objects;
create policy photos_update on storage.objects
  for update to authenticated
  using (bucket_id = 'report-photos')
  with check (bucket_id = 'report-photos');

-- خلص.
