-- =====================================================
-- منصة العلم والإيمان — ركن المذكرات (ترقية)
-- شغّل السكريبت ده مرة واحدة في Supabase → SQL Editor على المشروع qevjftfnxcelrlsunagq
--
-- اللي بيعمله:
--   1) عمود downloads: عدّاد تحميل لكل مذكرة
--   2) عمود course_id: ربط المذكرة بكورس (اختياري)
--   3) أعمدة جاهزة للمستقبل (مش مستخدمة في الواجهة لسه):
--      price        سعر المذكرة (0 = مجانية)
--      public_token توكن رابط المشاركة العام للمذكرة
--   4) دالة corner_note_download: بتزود العدّاد مرة لكل فتحة مذكرة
--
-- من غير السكريبت ده الموقع بيفضل شغال عادي، بس العدّاد والربط بالكورس
-- بيقفلوا لوحدهم في لوحة الأدمن لحد ما يتشغل.
-- =====================================================

begin;

-- 1) عدّاد التحميل
alter table public.corner_pages add column if not exists downloads integer not null default 0;

-- 2) ربط المذكرة بكورس (بدون foreign key مقصود عشان نوع id يفضل مرن)
alter table public.corner_pages add column if not exists course_id bigint;
create index if not exists corner_pages_course_id_idx on public.corner_pages (course_id);

-- 3) أعمدة مستقبلية: السعر + توكن الرابط العام
alter table public.corner_pages add column if not exists price numeric(10,2) not null default 0;
alter table public.corner_pages add column if not exists public_token text;
create unique index if not exists corner_pages_public_token_key
  on public.corner_pages (public_token) where public_token is not null;

-- 4) عدّاد التحميل: security definer عشان الزائر يقدر يعدّ من غير ما ياخد صلاحية تعديل
create or replace function public.corner_note_download(p_page text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare n integer;
begin
  update public.corner_pages
     set downloads = coalesce(downloads, 0) + 1
   where id = p_page::bigint
     and coalesce(is_active, true) = true
  returning downloads into n;
  return coalesce(n, 0);
end;
$$;

grant execute on function public.corner_note_download(text) to anon, authenticated;

commit;
