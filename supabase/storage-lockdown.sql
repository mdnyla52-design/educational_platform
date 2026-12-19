-- =====================================================
-- منصة العلم والإيمان — قفل الرفع على bucket platform_files
-- شغّله مرة واحدة في Supabase → SQL Editor على المشروع qevjftfnxcelrlsunagq
--
-- المشكلة: حاليًا أي حد — حتى من غير تسجيل دخول، بالمفتاح العام بس — يقدر يرفع
-- ملفات على bucket platform_files. اتأكدت عمليًا: رفع بلا تسجيل دخول بيرجع 200.
--
-- اللي بيتغيّر:
--   1) أي سياسة رفع/تعديل/حذف على storage.objects بتسمح لـ anon أو public
--      وبتخص platform_files (أو عامة على كل البكتات) بتتحول لـ authenticated بس.
--      السياسات اللي بتخص بكت تاني لوحده (receipts / pages) مش بتتلمس.
--   2) بتتحط سياسة رفع واحدة صريحة: platform_files_auth_insert لـ authenticated.
--   3) القراءة العامة زي ما هي (البكت public) — روابط الفيديوهات والمذكرات والفويس شغالة.
--
-- اللي بيرفع فعليًا على البكت ده (اتأكدت من الكود، كلهم مسجلين دخول):
--   - assets/css/chat.html  → رسائل الفويس (طالب مسجل دخول، الصفحة بترجع login.html لو مفيش جلسة)
--   - assets/css/admain-dashboard.html → فيديوهات/صور الكورسات (أدمن، وفيه تحقق من جلسة الأدمن)
--   مفيش أي مسار بيرفع كزائر.
--
-- الرجوع للوضع القديم (لو احتجت):
--   drop policy if exists platform_files_auth_insert on storage.objects;
--   create policy platform_files_public_insert on storage.objects
--     for insert to public with check (bucket_id = 'platform_files');
-- =====================================================

begin;

-- 1) منع anon من الكتابة على platform_files
do $$
declare p record;
    expr text;
begin
  for p in
    select policyname, cmd, qual, with_check, roles::text as roles_txt
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
      and (roles::text ilike '%anon%' or roles::text ilike '%public%')
  loop
    expr := coalesce(p.qual, '') || ' ' || coalesce(p.with_check, '');
    -- سيب أي سياسة خاصة ببكت تاني ومش بتخص platform_files
    if (expr ilike '%receipts%' or expr ilike '%pages%') and expr not ilike '%platform_files%' then
      continue;
    end if;
    execute format('alter policy %I on storage.objects to authenticated', p.policyname);
    raise notice 'locked policy: %', p.policyname;
  end loop;
end $$;

-- 2) سياسة رفع صريحة للمسجلين فقط
drop policy if exists platform_files_auth_insert on storage.objects;
create policy platform_files_auth_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'platform_files');

commit;

-- 3) معاينة النتيجة: كل السياسات الباقية على storage.objects
select policyname, cmd, roles::text as roles, qual, with_check
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by cmd, policyname;
