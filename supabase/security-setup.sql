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
-- ⚠️ متحطش المرحلة دي قبل ما الدوال التلاتة تكون شغالة والصفحات اترفعت
-- (تسجيل الدخول وتفعيل الأكواد واستعادة كلمة المرور بقوا عن طريق الدوال)

-- دالة فحص الأدمن (تتنفذ بصلاحيات المالك عشان تتخطى الـ RLS)
create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists(select 1 from public.admins where id = auth.uid());
$$;
grant execute on function public.is_admin() to authenticated;

-- لوحة الشرف: ترجع أعلى 10 طلاب بأعمدة آمنة فقط (بدون هواتف أو إيميلات)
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

-- profiles: كل طالب يشوف ويعدل صفه بس، والأدمن كل حاجة
alter table public.profiles enable row level security;
create policy profiles_select_own on public.profiles for select using (auth.uid() = id or public.is_admin());
create policy profiles_update_own on public.profiles for update using (auth.uid() = id or public.is_admin());
create policy profiles_admin_delete on public.profiles for delete using (public.is_admin());

-- admins: المستخدم يشوف صفه بس (فحص الأدمن)، والإدارة للأدمن
alter table public.admins enable row level security;
create policy admins_select_own on public.admins for select using (auth.uid() = id or public.is_admin());
create policy admins_admin_insert on public.admins for insert with check (public.is_admin());
create policy admins_admin_delete on public.admins for delete using (public.is_admin());

-- center_codes: القراءة للأدمن بس - التفعيل يتم عبر دالة redeem-center-code فقط
alter table public.center_codes enable row level security;
create policy center_codes_admin_select on public.center_codes for select using (public.is_admin());
create policy center_codes_admin_insert on public.center_codes for insert with check (public.is_admin());
create policy center_codes_admin_delete on public.center_codes for delete using (public.is_admin());

-- courses / lectures / sections / exams: قراءة عامة، تعديل للأدمن
alter table public.courses enable row level security;
create policy courses_public_select on public.courses for select using (true);
create policy courses_admin_write on public.courses for all using (public.is_admin());

alter table public.lectures enable row level security;
create policy lectures_public_select on public.lectures for select using (true);
create policy lectures_admin_write on public.lectures for all using (public.is_admin());

alter table public.course_sections enable row level security;
create policy course_sections_public_select on public.course_sections for select using (true);
create policy course_sections_admin_write on public.course_sections for all using (public.is_admin());

alter table public.exams enable row level security;
create policy exams_public_select on public.exams for select using (true);
create policy exams_admin_write on public.exams for all using (public.is_admin());

-- questions / options: للمسجلين بس (مش للعامة)، والتعديل للأدمن
-- ملحوظة: إخفاء is_correct تماماً محتاج تصحيح سيرفر (مرحلة لاحقة)
alter table public.questions enable row level security;
create policy questions_auth_select on public.questions for select using (auth.role() = 'authenticated' or public.is_admin());
create policy questions_admin_write on public.questions for all using (public.is_admin());

alter table public.options enable row level security;
create policy options_auth_select on public.options for select using (auth.role() = 'authenticated' or public.is_admin());
create policy options_admin_write on public.options for all using (public.is_admin());

-- course_subscriptions: الطالب يشوف اشتراكاته ويشترك في المجاني، والأدمن كل حاجة
alter table public.course_subscriptions enable row level security;
create policy subs_select_own on public.course_subscriptions for select using (student_id = auth.uid() or public.is_admin());
create policy subs_insert_own on public.course_subscriptions for insert with check (student_id = auth.uid());
create policy subs_admin_update on public.course_subscriptions for update using (public.is_admin());
create policy subs_admin_delete on public.course_subscriptions for delete using (public.is_admin());

-- subscription_requests: الطالب يقدم طلبه ويشوف طلباته، والأدمن كل حاجة
alter table public.subscription_requests enable row level security;
create policy subreq_select_own on public.subscription_requests for select using (student_id = auth.uid() or public.is_admin());
create policy subreq_insert_own on public.subscription_requests for insert with check (student_id = auth.uid());
create policy subreq_admin_update on public.subscription_requests for update using (public.is_admin());
create policy subreq_admin_delete on public.subscription_requests for delete using (public.is_admin());

-- نتائج وإجابات الطلاب: كل طالب بياناته فقط
alter table public.student_results enable row level security;
create policy results_select_own on public.student_results for select using (student_id = auth.uid() or public.is_admin());
create policy results_insert_own on public.student_results for insert with check (student_id = auth.uid());
create policy results_update_own on public.student_results for update using (student_id = auth.uid());

alter table public.student_answers enable row level security;
create policy answers_select_own on public.student_answers for select using (student_id = auth.uid() or public.is_admin());
create policy answers_insert_own on public.student_answers for insert with check (student_id = auth.uid());

alter table public.student_progress enable row level security;
create policy progress_select_own on public.student_progress for select using (student_id = auth.uid() or public.is_admin());
create policy progress_insert_own on public.student_progress for insert with check (student_id = auth.uid());
create policy progress_update_own on public.student_progress for update using (student_id = auth.uid());

alter table public.video_progress enable row level security;
create policy video_select_own on public.video_progress for select using (student_id = auth.uid() or public.is_admin());
create policy video_insert_own on public.video_progress for insert with check (student_id = auth.uid());
create policy video_update_own on public.video_progress for update using (student_id = auth.uid());

-- notifications: الطالب يشوف رسائله والعامة، والكتابة للأدمن
alter table public.notifications enable row level security;
create policy notifications_select on public.notifications for select using (student_id = auth.uid() or student_id is null or public.is_admin());
create policy notifications_admin_write on public.notifications for all using (public.is_admin());

-- البث المباشر: القراءة عامة، الكتابة للمسجلين، والإدارة للأدمن
alter table public.live_rooms enable row level security;
create policy live_rooms_public_select on public.live_rooms for select using (true);
create policy live_rooms_admin_write on public.live_rooms for all using (public.is_admin());

alter table public.live_messages enable row level security;
create policy live_messages_public_select on public.live_messages for select using (true);
create policy live_messages_auth_insert on public.live_messages for insert with check (auth.role() = 'authenticated');
create policy live_messages_admin_delete on public.live_messages for delete using (public.is_admin());

-- honor_roll_archives / platform_files: للأدمن (والملفات يقرأها المسجلون)
alter table public.honor_roll_archives enable row level security;
create policy honor_admin_write on public.honor_roll_archives for all using (public.is_admin());

alter table public.platform_files enable row level security;
create policy files_auth_select on public.platform_files for select using (auth.role() = 'authenticated' or public.is_admin());
create policy files_admin_write on public.platform_files for all using (public.is_admin());
