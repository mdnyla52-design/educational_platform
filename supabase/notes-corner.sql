-- =====================================================
-- منصة العلم والإيمان — ركن المذكرات (ترقية)
-- شغّل السكريبت ده مرة واحدة في Supabase → SQL Editor على المشروع qevjftfnxcelrlsunagq
--
-- اللي بيعمله:
--   1) أعمدة المذكرة: downloads (عدّاد تحميل)، course_id (ربط بكورس)،
--      description (وصف قصير)، price (0 = مجانية)، public_token (لينك المشاركة العام)
--   2) جدول note_purchases: طلبات شراء المذكرات المدفوعة (نفس منطق طلبات الدفع: طلب → موافقة أدمن)
--   3) دالة corner_note_download: بتزود العدّاد مرة لكل فتحة مذكرة
--
-- من غير السكريبت ده الموقع بيفضل شغال عادي: العدّاد وربط الكورس والسعر واللينك
-- بيقفلوا لوحدهم في الواجهة، والمذكرات كلها بتتعامل كمذكرات مجانية.
-- =====================================================

begin;

-- 1) أعمدة المذكرة
alter table public.corner_pages add column if not exists downloads integer not null default 0;
alter table public.corner_pages add column if not exists course_id bigint;
alter table public.corner_pages add column if not exists description text;
alter table public.corner_pages add column if not exists price numeric(10,2) not null default 0;
alter table public.corner_pages add column if not exists public_token text;

create index if not exists corner_pages_course_id_idx on public.corner_pages (course_id);
create unique index if not exists corner_pages_public_token_key
  on public.corner_pages (public_token) where public_token is not null;

-- 2) طلبات شراء المذكرات
create table if not exists public.note_purchases (
  id uuid primary key default gen_random_uuid(),
  page_id bigint not null references public.corner_pages(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(10,2) not null default 0,
  payment_method text,
  sender_phone text,
  receipt_url text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reject_reason text,
  created_at timestamptz not null default now()
);

create index if not exists note_purchases_page_idx on public.note_purchases (page_id);
create index if not exists note_purchases_student_idx on public.note_purchases (student_id);
create unique index if not exists note_purchases_one_approved
  on public.note_purchases (page_id, student_id) where status = 'approved';

alter table public.note_purchases enable row level security;

drop policy if exists note_purchases_select on public.note_purchases;
create policy note_purchases_select on public.note_purchases
  for select using (student_id = auth.uid() or public.is_admin());

drop policy if exists note_purchases_insert on public.note_purchases;
create policy note_purchases_insert on public.note_purchases
  for insert with check (student_id = auth.uid() and status = 'pending');

drop policy if exists note_purchases_admin_update on public.note_purchases;
create policy note_purchases_admin_update on public.note_purchases
  for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists note_purchases_admin_delete on public.note_purchases;
create policy note_purchases_admin_delete on public.note_purchases
  for delete using (public.is_admin());

-- 3) عدّاد التحميل: security definer عشان الزائر يقدر يعدّ من غير صلاحية تعديل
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
