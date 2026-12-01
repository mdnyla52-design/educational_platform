-- متابعة المشاهدة الحقيقية لكل محاضرة (نسبة + دقائق فعلية)
create table if not exists public.lecture_watch (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  course_id bigint not null references public.courses(id) on delete cascade,
  lecture_id uuid references public.lectures(id) on delete cascade,
  lecture_key uuid generated always as (coalesce(lecture_id, '00000000-0000-0000-0000-000000000000'::uuid)) stored,
  video_length int not null,
  chunks int[] not null default '{}',     -- أجزاء 5 ثواني اللي اتشافت فعلًا
  watched_seconds int not null default 0, -- ثواني الفيديو اللي اتشغلت فعلًا
  percent int not null default 0,
  last_position int not null default 0,
  last_report_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, course_id, lecture_key)
);
create index if not exists lecture_watch_course_idx on public.lecture_watch(course_id);
alter table public.lecture_watch enable row level security;
drop policy if exists "lw_select_own" on public.lecture_watch;
create policy "lw_select_own" on public.lecture_watch for select to authenticated
  using (student_id = auth.uid() or public.is_admin());
-- لا كتابة مباشرة من الطلاب: الكتابة بس عن طريق الدالة

-- إيقاف كتابة الطالب المباشرة في الجدول القديم (كان ممكن يكتب 100% بنفسه)
drop policy if exists "Students can insert their own progress" on public.video_progress;
drop policy if exists "Students can update their own progress" on public.video_progress;

create or replace function public.report_watch(p_course bigint, p_lecture uuid, p_length int, p_chunks int[], p_position int, p_seconds int)
returns json language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid(); v_row lecture_watch%rowtype; v_len int; v_elapsed numeric;
  v_allowed int; v_new int[]; v_add int; v_chunks int[]; v_pct int; v_secs int; v_maxidx int;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if p_course is null or p_length is null or p_length < 30 or p_length > 28800 then raise exception 'bad length'; end if;
  if not exists (select 1 from courses where id = p_course) then raise exception 'bad course'; end if;
  if p_lecture is not null and not exists (select 1 from lectures where id = p_lecture and course_id = p_course) then raise exception 'bad lecture'; end if;
  select * into v_row from lecture_watch where student_id = v_uid and course_id = p_course
    and lecture_key = coalesce(p_lecture, '00000000-0000-0000-0000-000000000000'::uuid) for update;
  if not found then
    v_len := p_length; v_elapsed := 20;
    insert into lecture_watch(student_id, course_id, lecture_id, video_length) values (v_uid, p_course, p_lecture, v_len)
      returning * into v_row;
  else
    v_len := v_row.video_length;
    v_elapsed := least(greatest(extract(epoch from (now() - v_row.last_report_at)), 0), 60);
  end if;
  v_maxidx := v_len / 5;
  -- أجزاء جديدة فقط، ضمن حدود الفيديو، وبحد أقصى حسب الوقت الحقيقي اللي عدّى (سرعة لحد 2.5x)
  v_allowed := ceil(v_elapsed * 2.5 / 5)::int + 2;
  select coalesce(array_agg(c order by c), '{}') into v_new from (
    select distinct c from unnest(coalesce(p_chunks,'{}')) c
    where c between 0 and v_maxidx and not (c = any(v_row.chunks)) order by c limit v_allowed) z;
  v_chunks := v_row.chunks || v_new;
  v_pct := least(100, round(cardinality(v_chunks) * 5 * 100.0 / v_len))::int;
  v_secs := least(greatest(coalesce(p_seconds,0),0), ceil(v_elapsed * 2.5))::int;
  update lecture_watch set chunks = v_chunks, percent = greatest(v_pct, percent),
    watched_seconds = watched_seconds + v_secs, last_position = greatest(least(coalesce(p_position,0), v_len), 0),
    last_report_at = now(), updated_at = now()
  where id = v_row.id returning * into v_row;
  if v_row.percent >= 90 and p_lecture is not null then
    update student_progress set is_watched = true where student_id = v_uid and lecture_id = p_lecture;
    if not found then insert into student_progress(student_id, lecture_id, is_watched) values (v_uid, p_lecture, true); end if;
  end if;
  return json_build_object('percent', v_row.percent, 'watched_seconds', v_row.watched_seconds, 'length', v_row.video_length);
end; $$;
revoke all on function public.report_watch(bigint, uuid, int, int[], int, int) from public, anon;
grant execute on function public.report_watch(bigint, uuid, int, int[], int, int) to authenticated;

-- النقاط: فيديو المحاضرة 90%+ = 10 نقاط، 50-89% = 5.  القديم (حسب الكورس) بيفضل محفوظ، وكل كورس بياخد الأكبر بين القديم والجديد (محدش بينزل)
create or replace function public.update_student_gamification_points()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_student_id uuid; v_exam int := 0; v_video int := 0; v_total int := 0;
begin
  v_student_id := NEW.student_id;
  if v_student_id is null then return NEW; end if;
  select coalesce(sum(case when score = 100 then 50 when score >= 50 then 25 else 0 end),0) into v_exam
    from student_results where student_id = v_student_id;
  select coalesce(sum(greatest(coalesce(l.pts,0), coalesce(n.pts,0))),0) into v_video from
    (select course_id, case when progress_percent = 100 then 20 when progress_percent >= 50 then 10 else 0 end as pts
       from video_progress where student_id = v_student_id) l
    full join
    (select course_id, sum(case when percent >= 90 then 10 when percent >= 50 then 5 else 0 end)::int as pts
       from lecture_watch where student_id = v_student_id group by course_id) n using (course_id);
  v_total := v_exam + v_video;
  update profiles set total_points = v_total, weekly_points = greatest(v_total - week_baseline, 0)
    where id = v_student_id;
  return NEW;
end; $$;
drop trigger if exists trigger_update_points_from_watch on public.lecture_watch;
create trigger trigger_update_points_from_watch after insert or update on public.lecture_watch
  for each row execute function public.update_student_gamification_points();

-- تقارير الأدمن
create or replace function public.admin_watch_summary()
returns table(student_id uuid, student_name text, stage text, total_seconds bigint, lectures_started bigint, lectures_done bigint, last_watch timestamptz)
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return query
  select p.id, p.full_name, p.stage, coalesce(sum(w.watched_seconds),0)::bigint,
         count(w.id)::bigint, count(w.id) filter (where w.percent >= 90)::bigint, max(w.updated_at)
  from profiles p left join lecture_watch w on w.student_id = p.id
  where not exists (select 1 from admins a where a.id = p.id)
  group by p.id, p.full_name, p.stage
  order by coalesce(sum(w.watched_seconds),0) desc, p.full_name;
end; $$;
revoke all on function public.admin_watch_summary() from public, anon;
grant execute on function public.admin_watch_summary() to authenticated;

create or replace function public.admin_watch_detail()
returns table(student_id uuid, student_name text, stage text, course_title text, lecture_title text, video_length int, watched_seconds int, percent int, last_watch timestamptz)
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return query
  select p.id, p.full_name, p.stage, c.title, coalesce(l.title, c.title), w.video_length, w.watched_seconds, w.percent, w.updated_at
  from lecture_watch w join profiles p on p.id = w.student_id join courses c on c.id = w.course_id left join lectures l on l.id = w.lecture_id
  order by p.full_name, c.title, w.updated_at desc;
end; $$;
revoke all on function public.admin_watch_detail() from public, anon;
grant execute on function public.admin_watch_detail() to authenticated;
