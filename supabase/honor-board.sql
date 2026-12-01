-- لوحة الشرف الأسبوعية + الأرشيف
alter table public.profiles add column if not exists week_baseline integer not null default 0;
alter table public.honor_roll_archives add column if not exists student_name text;
alter table public.honor_roll_archives drop constraint if exists honor_roll_archives_student_id_fkey;
alter table public.honor_roll_archives alter column student_id drop not null;
alter table public.honor_roll_archives add constraint honor_roll_archives_student_id_fkey
  foreign key (student_id) references public.profiles(id) on delete set null;

-- النقاط الأسبوعية = الكلية - خط الأساس (التصفير بيغير خط الأساس)
create or replace function public.update_student_gamification_points()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_student_id uuid; v_exam int := 0; v_video int := 0; v_total int := 0;
begin
  v_student_id := NEW.student_id;
  if v_student_id is null then return NEW; end if;
  select coalesce(sum(case when score = 100 then 50 when score >= 50 then 25 else 0 end),0) into v_exam
    from student_results where student_id = v_student_id;
  select coalesce(sum(case when progress_percent = 100 then 20 when progress_percent >= 50 then 10 else 0 end),0) into v_video
    from video_progress where student_id = v_student_id;
  v_total := v_exam + v_video;
  update profiles set total_points = v_total, weekly_points = greatest(v_total - week_baseline, 0)
    where id = v_student_id;
  return NEW;
end; $$;

-- منع الطالب من تعديل نقاطه بنفسه
create or replace function public.protect_points_columns()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated','anon') and not public.is_admin() then
    NEW.total_points := OLD.total_points;
    NEW.weekly_points := OLD.weekly_points;
    NEW.week_baseline := OLD.week_baseline;
  end if;
  return NEW;
end; $$;
drop trigger if exists ensure_points_protected on public.profiles;
create trigger ensure_points_protected before update on public.profiles
  for each row execute function public.protect_points_columns();

-- لوحة الشرف: بدون أدمن وبدون صفر نقاط، تعادل بالنقاط الكلية
create or replace function public.get_leaderboard(p_stage text default null)
returns table(id uuid, full_name text, weekly_points integer, total_points integer)
language sql stable security definer set search_path to 'public' as $$
  with norm as (
    select p.id, p.full_name, p.weekly_points, p.total_points,
      case lower(trim(p.stage))
        when 'prep1' then 'الصف الأول الإعدادي' when 'prep2' then 'الصف الثاني الإعدادي' when 'prep3' then 'الصف الثالث الإعدادي'
        when 'sec1' then 'الصف الأول الثانوي' when 'sec2' then 'الصف الثاني الثانوي' when 'sec3' then 'الصف الثالث الثانوي'
        else trim(p.stage) end as stage_norm
    from public.profiles p
    where not exists (select 1 from public.admins a where a.id = p.id)
  ),
  param as (
    select case lower(trim(p_stage))
        when 'prep1' then 'الصف الأول الإعدادي' when 'prep2' then 'الصف الثاني الإعدادي' when 'prep3' then 'الصف الثالث الإعدادي'
        when 'sec1' then 'الصف الأول الثانوي' when 'sec2' then 'الصف الثاني الثانوي' when 'sec3' then 'الصف الثالث الثانوي'
        else trim(p_stage) end as stage_norm
  )
  select n.id, n.full_name, n.weekly_points, n.total_points
  from norm n
  where n.weekly_points > 0 and (p_stage is null or n.stage_norm = (select stage_norm from param))
  order by n.weekly_points desc, n.total_points desc, n.full_name
  limit 10;
$$;

-- أرشفة الأسبوع: أعلى 10 في كل مرحلة + تصفير، خطوة واحدة للأدمن فقط
create or replace function public.admin_archive_week()
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_now timestamptz := now(); v_week int; v_year int; v_count int;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  v_week := extract(week from (v_now at time zone 'Africa/Cairo'))::int;
  v_year := extract(isoyear from (v_now at time zone 'Africa/Cairo'))::int;
  insert into honor_roll_archives(student_id, student_name, weekly_points, rank, week_number, year, stage, archived_at)
  select r.id, r.full_name, r.weekly_points, r.rk::int, v_week, v_year, r.stage, v_now
  from (
    select p.id, p.full_name, p.weekly_points, trim(p.stage) as stage,
      row_number() over (partition by trim(p.stage) order by p.weekly_points desc, p.total_points desc, p.full_name) as rk
    from profiles p
    where p.weekly_points > 0 and p.stage is not null and not exists (select 1 from admins a where a.id = p.id)
  ) r where r.rk <= 10;
  get diagnostics v_count = row_count;
  if v_count = 0 then return json_build_object('archived', 0); end if;
  update profiles set week_baseline = total_points, weekly_points = 0
    where weekly_points <> 0 or week_baseline <> total_points;
  return json_build_object('archived', v_count, 'week', v_week, 'year', v_year);
end; $$;
revoke all on function public.admin_archive_week() from public, anon;
grant execute on function public.admin_archive_week() to authenticated;

-- الأول والتاني من الأسابيع اللي فاتت لمرحلة الطالب (أسماء فقط)
create or replace function public.get_honor_archive(p_stage text)
returns table(archived_at timestamptz, week_number int, year int, rank int, student_name text, weekly_points int)
language sql stable security definer set search_path to 'public' as $$
  with b as (
    select distinct h.archived_at from honor_roll_archives h
    where trim(h.stage) = trim(p_stage) order by h.archived_at desc limit 8
  )
  select h.archived_at, h.week_number, h.year, h.rank, coalesce(h.student_name, p.full_name, 'طالب'), h.weekly_points
  from honor_roll_archives h join b using (archived_at) left join profiles p on p.id = h.student_id
  where trim(h.stage) = trim(p_stage) and h.rank <= 2
  order by h.archived_at desc, h.rank;
$$;
grant execute on function public.get_honor_archive(text) to authenticated;
