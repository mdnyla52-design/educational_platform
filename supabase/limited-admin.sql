-- =====================================================
-- منصة العلم والإيمان — نوع الأدمن (كامل / محدود)
-- الأدمن المحدود: نفس صلاحيات الأدمن العادي، ما عدا
--   1) تاب الإحصائيات وتاب الأرشيف (محجوبين بالكامل)
--   2) كل الأرقام المالية (أسعار، مبالغ، قيم أكواد وكوبونات، إيصالات تحويل)
-- الحجب هنا على السيرفر: سياسات RLS + دوال/views بترجّع قيم مقنّعة.
-- كل الأدمن الحاليين بيفضلوا 'full' تلقائي، ومفيش أي صف بيانات بيتغير.
-- =====================================================

begin;

-- ==================== 1) عمود نوع الأدمن ====================
alter table public.admins add column if not exists admin_type text not null default 'full';
-- الأدمن الموجودين بيفضلوا 'full' (الافتراضي وقت الإضافة). بعد كده أي إضافة جديدة
-- من غير تحديد نوع صريح بتطلع 'limited' — أأمن افتراضي.
alter table public.admins alter column admin_type set default 'limited';
alter table public.admins drop constraint if exists admins_admin_type_check;
alter table public.admins add constraint admins_admin_type_check
  check (admin_type in ('full', 'limited'));

-- ==================== 2) دوال مساعدة ====================
create or replace function public.is_full_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins a
    where a.id = auth.uid() and a.admin_type = 'full'
  );
$$;
grant execute on function public.is_full_admin() to authenticated;

-- ==================== 3) سياسات جدول الأدمن ====================
-- أي أدمن (كامل أو محدود) يشوف قائمة الأدمن ونوع كل واحد
drop policy if exists admins_admin_select on public.admins;
create policy admins_admin_select on public.admins for select using (public.is_admin());

-- الأدمن الكامل يضيف أي نوع. الأدمن المحدود يضيف "محدود" بس
-- (من غير كده يقدر يعمل لنفسه أدمن كامل ويلف على كل الحجب).
drop policy if exists admins_admin_insert on public.admins;
create policy admins_admin_insert on public.admins for insert
  with check (public.is_full_admin() or (public.is_admin() and admin_type = 'limited'));

-- تغيير نوع أدمن: للأدمن الكامل بس
drop policy if exists admins_admin_update on public.admins;
create policy admins_admin_update on public.admins for update
  using (public.is_full_admin()) with check (public.is_full_admin());

-- سحب صلاحية الأدمن: الكامل من أي حد، المحدود من الأدمن المحدود بس
drop policy if exists admins_admin_delete on public.admins;
create policy admins_admin_delete on public.admins for delete
  using (public.is_full_admin() or (public.is_admin() and admin_type = 'limited'));

-- ==================== 4) حجب جداول الفلوس عن الأدمن المحدود ====================
-- سياسات RESTRICTIVE بتتضاف (AND) على السياسات الموجودة، فمش بتكسر أي وصول شغال.

-- أكواد الكروت: قيمتها مالية
drop policy if exists center_codes_full_admin_read on public.center_codes;
create policy center_codes_full_admin_read on public.center_codes as restrictive for select
  using (public.is_full_admin());

-- طلبات الاشتراك: صاحب الطلب أو الأدمن الكامل
drop policy if exists subscription_requests_no_money on public.subscription_requests;
create policy subscription_requests_no_money on public.subscription_requests as restrictive for select
  using (public.is_full_admin() or student_id = auth.uid());

-- أرشيف لوحة الشرف: فيه مبالغ مدفوعة
drop policy if exists honor_roll_full_admin_read on public.honor_roll_archives;
create policy honor_roll_full_admin_read on public.honor_roll_archives as restrictive for select
  using (public.is_full_admin());

-- كوبونات الخصم: قيمتها مالية (الطالب بيستخدمها عبر دالة على السيرفر)
drop policy if exists coupons_full_admin_read on public.coupons;
create policy coupons_full_admin_read on public.coupons as restrictive for select
  using (public.is_full_admin());

-- ==================== 5) بدائل آمنة للأدمن المحدود ====================

-- طلبات الاشتراك بدون مبالغ ولا روابط إيصالات
create or replace view public.admin_subscription_requests as
  select r.id,
         r.student_id,
         r.course_id,
         r.bundle_id,
         r.center_code,
         r.coupon_code,
         r.coupon_id,
         r.status,
         r.created_at,
         r.payment_method,
         r.sender_phone,
         r.reject_reason,
         case when public.is_full_admin() then r.amount_paid else null end as amount_paid,
         case when public.is_full_admin() then r.expected_price else null end as expected_price,
         case when public.is_full_admin() then r.original_price else null end as original_price,
         case when public.is_full_admin() then r.receipt_url else null end as receipt_url
  from public.subscription_requests r
  where public.is_admin();

-- أرشيف لوحة الشرف بدون أي أعمدة مالية
create or replace view public.admin_honor_roll_archives as
  select h.id, h.archived_at, h.week_number, h.year, h.rank, h.student_name, h.stage
  from public.honor_roll_archives h
  where public.is_admin();

grant select on public.admin_subscription_requests to authenticated;
grant select on public.admin_honor_roll_archives to authenticated;

-- ==================== 6) دوال الأدمن المحدود ====================

-- الطلبات المعلقة مع اسم الطالب والكورس (بدون مبالغ ولا إيصالات لو الأدمن محدود)
create or replace function public.admin_pending_requests()
returns table(
  id uuid, student_id uuid, course_id bigint, bundle_id uuid, status text, created_at timestamptz,
  student_name text, student_code text, course_title text, payment_method text, sender_phone text,
  amount_paid numeric, receipt_url text
)
language sql stable security definer
set search_path = public
as $$
  select r.id, r.student_id, r.course_id, r.bundle_id, r.status, r.created_at,
         p.full_name, p.student_code, k.title, r.payment_method, r.sender_phone,
         case when public.is_full_admin() then r.amount_paid else null end,
         case when public.is_full_admin() then r.receipt_url else null end
  from public.subscription_requests r
  left join public.profiles p on p.id = r.student_id
  left join public.courses k on k.id = r.course_id
  where public.is_admin() and r.status = 'pending'
  order by r.created_at desc;
$$;
grant execute on function public.admin_pending_requests() to authenticated;

-- قائمة أكواد الكروت بدون القيمة لو الأدمن محدود
create or replace function public.admin_center_codes_list()
returns table(id uuid, code text, code_type text, course_id bigint, is_used boolean, created_at timestamptz, course_title text, price numeric)
language sql stable security definer
set search_path = public
as $$
  select c.id, c.code, c.code_type, c.course_id, c.is_used, c.created_at,
         coalesce(k.title, 'عام'),
         case when public.is_full_admin() then c.price else null end
  from public.center_codes c
  left join public.courses k on k.id = c.course_id
  where public.is_admin()
  order by c.created_at desc
  limit 100;
$$;
grant execute on function public.admin_center_codes_list() to authenticated;

-- عدد الأكواد المتاحة (رقم مش مال)
create or replace function public.admin_unused_codes_count()
returns bigint
language sql stable security definer
set search_path = public
as $$
  select case when public.is_admin() then (select count(*) from public.center_codes c where c.is_used = false) else 0 end;
$$;
grant execute on function public.admin_unused_codes_count() to authenticated;

-- ==================== 7) حجب تاب الإحصائيات ====================
-- admin_stats بترجع إيرادات ومبالغ وقيم كروت، فبتتقفل للأدمن المحدود بالكامل.
-- الدالة الأصلية بتتسمى admin_stats_full_only وبيتسحب منها التنفيذ عن المستخدمين،
-- وبعدها بنعمل admin_stats جديدة بتسمح للأدمن الكامل بس.
do $$
declare
  sig text;
begin
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'admin_stats_full_only'
  ) then
    select 'public.admin_stats(' || pg_get_function_identity_arguments(p.oid) || ')'
      into sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'admin_stats' and p.prokind = 'f'
     limit 1;
    if sig is not null then
      execute 'alter function ' || sig || ' rename to admin_stats_full_only';
      execute 'revoke all on function public.admin_stats_full_only(' ||
              (select pg_get_function_identity_arguments(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'admin_stats_full_only' limit 1) ||
              ') from public, anon, authenticated';
    end if;
  end if;
end $$;

create or replace function public.admin_stats(p_from date, p_to date)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
begin
  if not public.is_full_admin() then
    raise exception 'الإحصائيات متاحة للأدمن الكامل فقط.' using errcode = '42501';
  end if;
  return (public.admin_stats_full_only(p_from, p_to))::jsonb;
end $$;
grant execute on function public.admin_stats(date, date) to authenticated;

-- ==================== 8) تقنيع مبالغ الباقات والكوبونات ====================
-- الدالتين بيرجّعوا JSON فيه أسعار وإيرادات وقيم خصم. بنلفّهما في دالة تانية
-- بترجّع نفس الشكل بس بمبالغ null لو الأدمن محدود، وبنسحب التنفيذ المباشر عنهم.
do $$
declare
  rt text;
begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.proname = 'admin_bundles_list_raw') then
    select pg_get_function_result(p.oid) into rt
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'admin_bundles_list' limit 1;
    if rt is not null then
      execute 'alter function public.admin_bundles_list() rename to admin_bundles_list_raw';
      execute 'revoke all on function public.admin_bundles_list_raw() from public, anon, authenticated';
      execute $f$
        create or replace function public.admin_bundles_list() returns jsonb
        language sql stable security definer set search_path = public as $b$
          select case
            when public.is_full_admin() then public.admin_bundles_list_raw()::jsonb
            else coalesce((
              select jsonb_agg(
                jsonb_set(jsonb_set(b, '{price}', 'null'::jsonb), '{revenue}', 'null'::jsonb)
                || jsonb_build_object('courses', coalesce((
                     select jsonb_agg(c - 'price')
                     from jsonb_array_elements(coalesce(b -> 'courses', '[]'::jsonb)) c
                   ), '[]'::jsonb))
              )
              from jsonb_array_elements(coalesce(public.admin_bundles_list_raw()::jsonb, '[]'::jsonb)) b
            ), '[]'::jsonb)
          end;
        $b$;
      $f$;
      execute 'grant execute on function public.admin_bundles_list() to authenticated';
    end if;
  end if;

  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.proname = 'admin_coupons_list_raw') then
    select pg_get_function_result(p.oid) into rt
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'admin_coupons_list' limit 1;
    if rt is not null then
      execute 'alter function public.admin_coupons_list() rename to admin_coupons_list_raw';
      execute 'revoke all on function public.admin_coupons_list_raw() from public, anon, authenticated';
      execute $f$
        create or replace function public.admin_coupons_list() returns jsonb
        language sql stable security definer set search_path = public as $b$
          select case
            when public.is_full_admin() then public.admin_coupons_list_raw()::jsonb
            else coalesce((
              select jsonb_agg(c - 'value' - 'discount_total' - 'discount' - 'amount' - 'price')
              from jsonb_array_elements(coalesce(public.admin_coupons_list_raw()::jsonb, '[]'::jsonb)) c
            ), '[]'::jsonb)
          end;
        $b$;
      $f$;
      execute 'grant execute on function public.admin_coupons_list() to authenticated';
    end if;
  end if;
end $$;

commit;
