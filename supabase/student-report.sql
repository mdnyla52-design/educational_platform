-- تقرير شامل عن الطالب (للأدمن فقط) لاستخدامه في رسالة ولي الأمر
create or replace function public.admin_student_report(p_student uuid)
returns json language plpgsql stable security definer set search_path to 'public' as $$
declare v_p profiles%rowtype; v_stage text; v_rank int; v_peers int; v_res json;
  v_gold int; v_silver int; v_bronze int; v_certs int;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select * into v_p from profiles where id = p_student;
  if not found then raise exception 'student not found'; end if;
  v_stage := case lower(trim(v_p.stage))
    when 'prep1' then 'الصف الأول الإعدادي' when 'prep2' then 'الصف الثاني الإعدادي' when 'prep3' then 'الصف الثالث الإعدادي'
    when 'sec1' then 'الصف الأول الثانوي' when 'sec2' then 'الصف الثاني الثانوي' when 'sec3' then 'الصف الثالث الثانوي'
    else trim(v_p.stage) end;
  select count(*) into v_peers from profiles q where not exists (select 1 from admins a where a.id = q.id) and q.weekly_points > 0
    and case lower(trim(q.stage)) when 'prep1' then 'الصف الأول الإعدادي' when 'prep2' then 'الصف الثاني الإعدادي' when 'prep3' then 'الصف الثالث الإعدادي'
        when 'sec1' then 'الصف الأول الثانوي' when 'sec2' then 'الصف الثاني الثانوي' when 'sec3' then 'الصف الثالث الثانوي' else trim(q.stage) end = v_stage;
  if v_p.weekly_points > 0 then
    select 1 + count(*) into v_rank from profiles q where not exists (select 1 from admins a where a.id = q.id) and q.weekly_points > 0
      and case lower(trim(q.stage)) when 'prep1' then 'الصف الأول الإعدادي' when 'prep2' then 'الصف الثاني الإعدادي' when 'prep3' then 'الصف الثالث الإعدادي'
        when 'sec1' then 'الصف الأول الثانوي' when 'sec2' then 'الصف الثاني الثانوي' when 'sec3' then 'الصف الثالث الثانوي' else trim(q.stage) end = v_stage
      and (q.weekly_points > v_p.weekly_points or (q.weekly_points = v_p.weekly_points and (q.total_points > v_p.total_points
           or (q.total_points = v_p.total_points and q.full_name < v_p.full_name))));
  end if;
  select count(*) filter (where rank=1), count(*) filter (where rank=2), count(*) filter (where rank=3), count(*)
    into v_gold, v_silver, v_bronze, v_certs from student_certificates where student_id = p_student and not revoked;
  return json_build_object(
    'name', v_p.full_name, 'code', v_p.student_code, 'stage', v_stage, 'student_phone', v_p.student_phone, 'parent_phone', v_p.parent_phone,
    'governorate', v_p.governorate, 'joined', v_p.created_at, 'last_active', v_p.last_active_date,
    'total_points', v_p.total_points, 'weekly_points', v_p.weekly_points, 'streak', v_p.current_streak,
    'rank', v_rank, 'rank_of', v_peers, 'gold', v_gold, 'silver', v_silver, 'bronze', v_bronze, 'certificates', v_certs,
    'honor_streak', public.honor_streak(p_student),
    'exams', coalesce((select json_agg(json_build_object('title', coalesce(e.title, 'امتحان'), 'score', r.score, 'date', r.submission_date) order by r.submission_date)
        from student_results r left join exams e on e.id = r.exam_id where r.student_id = p_student), '[]'::json),
    'courses', coalesce((select json_agg(json_build_object('title', c.title,
        'since', s.created_at,
        'lectures_total', case when (select count(*) from lectures l where l.course_id = c.id and l.is_visible is not false) > 0
                               then (select count(*) from lectures l where l.course_id = c.id and l.is_visible is not false)
                               when c.video_url is not null then 1 else 0 end,
        'lectures_done', (select count(*) from lecture_watch w where w.student_id = p_student and w.course_id = c.id and w.percent >= 90),
        'avg_percent', (select coalesce(round(avg(w.percent)),0) from lecture_watch w where w.student_id = p_student and w.course_id = c.id),
        'minutes', (select coalesce(round(sum(w.watched_seconds)/60.0),0) from lecture_watch w where w.student_id = p_student and w.course_id = c.id))
        order by s.created_at)
        from course_subscriptions s join courses c on c.id = s.course_id where s.student_id = p_student and s.status = 'active'), '[]'::json)
  );
end; $$;
revoke all on function public.admin_student_report(uuid) from public, anon;
grant execute on function public.admin_student_report(uuid) to authenticated;

-- ملخص المشاهدة لكل طالب + رقم ولي الأمر + إجمالي محاضرات كورساته المشترك فيها
drop function if exists public.admin_watch_summary();
create or replace function public.admin_watch_summary()
returns table(student_id uuid, student_name text, stage text, parent_phone text, total_seconds bigint, lectures_started bigint, lectures_done bigint, lectures_total bigint, last_watch timestamptz)
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return query
  select p.id, p.full_name, p.stage, p.parent_phone,
         coalesce((select sum(w.watched_seconds) from lecture_watch w where w.student_id = p.id), 0)::bigint,
         (select count(*) from lecture_watch w where w.student_id = p.id)::bigint,
         (select count(*) from lecture_watch w where w.student_id = p.id and w.percent >= 90)::bigint,
         coalesce((select sum(case when (select count(*) from lectures l where l.course_id = c.id and l.is_visible is not false) > 0
                                   then (select count(*) from lectures l where l.course_id = c.id and l.is_visible is not false)
                                   when c.video_url is not null then 1 else 0 end)
                   from course_subscriptions s join courses c on c.id = s.course_id where s.student_id = p.id and s.status = 'active'), 0)::bigint,
         (select max(w.updated_at) from lecture_watch w where w.student_id = p.id)
  from profiles p
  where not exists (select 1 from admins a where a.id = p.id)
  order by 5 desc, p.full_name;
end; $$;
revoke all on function public.admin_watch_summary() from public, anon;
grant execute on function public.admin_watch_summary() to authenticated;
