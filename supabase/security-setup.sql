-- =====================================================
-- منصة العلم والإيمان - إعداد الأمان
-- المرحلة 1: شغّلها قبل نشر الدوال (تنشئ جداول الدوال)
-- المرحلة 2: شغّلها فقط بعد نشر الدوال ورفع الصفحات المعدلة والتأكد إن الموقع شغال
-- =====================================================


-- ==================== المرحلة 1 ====================

-- جدول تحديد معدل المحاولات للدوال
create table if not exists public.rate_limits (
  key text primary key,
  count integer not null default 0,
  window_start timestamptz not null default now()
);
alter table public.rate_limits enable row level security;
-- مفيش سياسات = ممنوع على الكل، وسيرفر الدوال بس اللي يوصله
grant all on public.rate_limits to service_role;

-- سجل محاولات استعادة كلمة المرور (لمتابعة المدرس)
create table if not exists public.reset_logs (
  id bigint generated always as identity primary key,
  student_phone text,
  ip text,
  success boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.reset_logs enable row level security;
grant all on public.reset_logs to service_role;


-- ==================== المرحلة 2 ====================


-- دوال مساعدة (اتعملت قبل قفل السياسات)
create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists(select 1 from public.admins where id = auth.uid());
$$;
grant execute on function public.is_admin() to authenticated;

-- لوحة الشرف: أعلى 10 طلاب بأعمدة آمنة فقط (بدون هواتف أو إيميلات)
create or replace function public.get_leaderboard(p_stage text default null)
returns table(id uuid, full_name text, weekly_points integer, total_points integer)
language sql stable security definer
set search_path = public
as $$
  select p.id, p.full_name, p.weekly_points, p.total_points
  from public.profiles p
  where (p_stage is null or p.stage = p_stage)
  order by p.weekly_points desc
  limit 10;
$$;
grant execute on function public.get_leaderboard(text) to authenticated;

-- ===== DROP old overly-permissive policies =====
drop policy if exists "Allow full access to authenticated users" on public.admins;
drop policy if exists "Enable read access for all users" on public.profiles;
drop policy if exists "الكل يقدر يقرا البيانات" on public.profiles;
drop policy if exists "Allow full access to authenticated users" on public.center_codes;
drop policy if exists "Allow students to check unused codes" on public.center_codes;
drop policy if exists "Allow students to use codes" on public.center_codes;
drop policy if exists "Public insert access for center_codes" on public.center_codes;
drop policy if exists "Public select access for center_codes" on public.center_codes;
drop policy if exists "code_center to admin" on public.center_codes;
drop policy if exists "Public read on options" on public.options;
drop policy if exists "Public read on questions" on public.questions;
drop policy if exists "Allow authenticated users to select course subscriptions" on public.course_subscriptions;
drop policy if exists "Allow authenticated users to update course subscriptions" on public.course_subscriptions;
drop policy if exists "Allow full access to authenticated users" on public.course_subscriptions;
drop policy if exists "allow admin to update subscriptions" on public.course_subscriptions;
drop policy if exists "Allow Insert Subscription" on public.subscription_requests;
drop policy if exists "Allow Select Subscription" on public.subscription_requests;
drop policy if exists "Allow delete for authenticated users" on public.subscription_requests;
drop policy if exists "Allow full access to authenticated users" on public.subscription_requests;
drop policy if exists "allowed insert for all" on public.subscription_requests;
drop policy if exists "allowed operatoins" on public.subscription_requests;
drop policy if exists "Allow full access to authenticated users" on public.student_results;
drop policy if exists "Allow full access to authenticated users" on public.student_progress;
drop policy if exists "Allow full access to authenticated users" on public.notifications;
drop policy if exists "Allow authenticated full access" on public.honor_roll_archives;
drop policy if exists "Allow authenticated users to insert courses" on public.courses;

-- ===== ADD missing tight policies =====
-- profiles: الأدمن يشوف كل الطلاب (الطالب يشوف نفسه بسياسة قديمة موجودة)
create policy profiles_admin_select on public.profiles for select using (public.is_admin());

-- center_codes: الأدمن بس (التفعيل بيتم عبر دالة السيرفر بمفتاح service_role)
create policy center_codes_admin_select on public.center_codes for select using (public.is_admin());
create policy center_codes_admin_insert on public.center_codes for insert with check (public.is_admin());
create policy center_codes_admin_update on public.center_codes for update using (public.is_admin());
create policy center_codes_admin_delete on public.center_codes for delete using (public.is_admin());

-- options / questions: المسجلون بس (إخفاء is_correct الكامل مرحلة لاحقة)
create policy options_auth_select on public.options for select using (auth.role() = 'authenticated');
create policy questions_auth_select on public.questions for select using (auth.role() = 'authenticated');

-- admins: المستخدم يشوف صفه بس، والإدارة للأدمن
create policy admins_select_own on public.admins for select using (auth.uid() = id);
create policy admins_admin_insert on public.admins for insert with check (public.is_admin());
create policy admins_admin_delete on public.admins for delete using (public.is_admin());

-- وصول الأدمن للجداول اللي كانت معتمدة على السياسة العامة المحذوفة
create policy notifications_admin_all on public.notifications for all using (public.is_admin());
create policy honor_roll_admin_all on public.honor_roll_archives for all using (public.is_admin());
create policy student_results_admin_all on public.student_results for all using (public.is_admin());
create policy student_progress_admin_all on public.student_progress for all using (public.is_admin());
create policy subscription_requests_admin_all on public.subscription_requests for all using (public.is_admin());
