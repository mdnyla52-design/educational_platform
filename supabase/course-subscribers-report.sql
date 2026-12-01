-- مشتركو كورس معيّن مع نسبة المشاهدة (للأدمن فقط)
create or replace function public.admin_course_subscribers(p_course bigint)
returns table(student_id uuid, parent_phone text, lectures_total bigint, lectures_done bigint, avg_percent numeric, minutes numeric)
language plpgsql stable security definer set search_path to 'public' as $$
declare v_total bigint;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select case when (select count(*) from lectures l where l.course_id = c.id and l.is_visible is not false) > 0
              then (select count(*) from lectures l where l.course_id = c.id and l.is_visible is not false)
              when c.video_url is not null then 1 else 0 end into v_total from courses c where c.id = p_course;
  return query
  select s.student_id, p.parent_phone, coalesce(v_total,0)::bigint,
    (select count(*) from lecture_watch w where w.student_id = s.student_id and w.course_id = p_course and w.percent >= 90)::bigint,
    (select coalesce(round(avg(w.percent)),0) from lecture_watch w where w.student_id = s.student_id and w.course_id = p_course),
    (select coalesce(round(sum(w.watched_seconds)/60.0),0) from lecture_watch w where w.student_id = s.student_id and w.course_id = p_course)
  from course_subscriptions s join profiles p on p.id = s.student_id
  where s.course_id = p_course;
end; $$;
revoke all on function public.admin_course_subscribers(bigint) from public, anon;
grant execute on function public.admin_course_subscribers(bigint) to authenticated;

-- تقرير الطالب عن كورس واحد فقط (للرسالة لولي الأمر)
create or replace function public.admin_student_course_report(p_student uuid, p_course bigint)
returns json language plpgsql stable security definer set search_path to 'public' as $$
declare v_base json; v_c courses%rowtype; v_s course_subscriptions%rowtype; v_total int;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select * into v_c from courses where id = p_course;
  if not found then raise exception 'course not found'; end if;
  select * into v_s from course_subscriptions where student_id = p_student and course_id = p_course order by created_at desc limit 1;
  if not found then raise exception 'not subscribed'; end if;
  v_base := public.admin_student_report(p_student);
  select case when (select count(*) from lectures l where l.course_id = p_course and l.is_visible is not false) > 0
              then (select count(*) from lectures l where l.course_id = p_course and l.is_visible is not false)
              when v_c.video_url is not null then 1 else 0 end into v_total;
  return json_build_object(
    'name', v_base->>'name', 'code', v_base->>'code', 'stage', v_base->>'stage', 'parent_phone', v_base->>'parent_phone',
    'rank', v_base->'rank', 'rank_of', v_base->'rank_of', 'weekly_points', v_base->'weekly_points', 'total_points', v_base->'total_points',
    'course_title', v_c.title, 'since', v_s.created_at, 'sub_status', v_s.status, 'last_active', v_base->>'last_active',
    'lectures_total', v_total,
    'lectures_done', (select count(*) from lecture_watch w where w.student_id = p_student and w.course_id = p_course and w.percent >= 90),
    'avg_percent', (select coalesce(round(avg(w.percent)),0) from lecture_watch w where w.student_id = p_student and w.course_id = p_course),
    'minutes', (select coalesce(round(sum(w.watched_seconds)/60.0),0) from lecture_watch w where w.student_id = p_student and w.course_id = p_course),
    'lectures', coalesce((select json_agg(json_build_object('title', l.title, 'percent', coalesce(w.percent,0)) order by l.sort_order, l.created_at)
        from lectures l left join lecture_watch w on w.lecture_id = l.id and w.student_id = p_student
        where l.course_id = p_course and l.is_visible is not false), '[]'::json),
    'exams', coalesce((select json_agg(json_build_object('title', coalesce(e.title,'امتحان'), 'score', r.score, 'date', r.submission_date) order by r.submission_date)
        from student_results r join exams e on e.id = r.exam_id where r.student_id = p_student and e.course_id = p_course), '[]'::json),
    'course_exams_total', (select count(*) from exams e where e.course_id = p_course)
  );
end; $$;
revoke all on function public.admin_student_course_report(uuid, bigint) from public, anon;
grant execute on function public.admin_student_course_report(uuid, bigint) to authenticated;
