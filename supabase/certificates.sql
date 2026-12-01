-- شهادات التفوق الأسبوعية + شارة "صقر الصدارة"
create table if not exists public.student_certificates (
  id uuid primary key default gen_random_uuid(),
  cert_no text not null unique,
  student_id uuid references public.profiles(id) on delete set null,
  student_name text not null,
  stage text,
  rank int not null check (rank between 1 and 3),
  weekly_points int not null default 0,
  week_number int not null,
  year int not null,
  issued_at timestamptz not null default now(),
  revoked boolean not null default false
);
create index if not exists student_certificates_student_idx on public.student_certificates(student_id);
alter table public.student_certificates enable row level security;
drop policy if exists "cert_select_own" on public.student_certificates;
create policy "cert_select_own" on public.student_certificates for select to authenticated
  using ((student_id = auth.uid() and not revoked) or public.is_admin());
drop policy if exists "cert_admin_update" on public.student_certificates;
create policy "cert_admin_update" on public.student_certificates for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- عدد الأسابيع المتتالية (من آخر أرشفة) اللي الطالب كان فيها في أعلى 10
create or replace function public.honor_streak(p_student uuid)
returns int language plpgsql stable security definer set search_path to 'public' as $$
declare v_n int := 0; r record;
begin
  for r in select distinct archived_at from honor_roll_archives order by archived_at desc loop
    if exists (select 1 from honor_roll_archives h where h.archived_at = r.archived_at and h.student_id = p_student) then
      v_n := v_n + 1;
    else exit; end if;
  end loop;
  return v_n;
end; $$;
revoke all on function public.honor_streak(uuid) from public, anon;
grant execute on function public.honor_streak(uuid) to authenticated;

-- لوحة الشرف مع الميداليات والشارة
drop function if exists public.get_leaderboard(text);
create or replace function public.get_leaderboard(p_stage text default null)
returns table(id uuid, full_name text, weekly_points integer, total_points integer, gold int, silver int, bronze int, streak int)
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
  ),
  top as (
    select n.* from norm n
    where n.weekly_points > 0 and (p_stage is null or n.stage_norm = (select stage_norm from param))
    order by n.weekly_points desc, n.total_points desc, n.full_name
    limit 10
  )
  select t.id, t.full_name, t.weekly_points, t.total_points,
    (select count(*)::int from honor_roll_archives h where h.student_id = t.id and h.rank = 1),
    (select count(*)::int from honor_roll_archives h where h.student_id = t.id and h.rank = 2),
    (select count(*)::int from honor_roll_archives h where h.student_id = t.id and h.rank = 3),
    public.honor_streak(t.id)
  from top t
  order by t.weekly_points desc, t.total_points desc, t.full_name;
$$;
grant execute on function public.get_leaderboard(text) to authenticated;

-- الأرشفة + إصدار الشهادات (المراكز 1 و2 و3 في كل مرحلة) في خطوة واحدة
create or replace function public.admin_archive_week()
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_now timestamptz := now(); v_week int; v_year int; v_count int; v_certs int;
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
  if v_count = 0 then return json_build_object('archived', 0, 'certificates', 0); end if;
  insert into student_certificates(cert_no, student_id, student_name, stage, rank, weekly_points, week_number, year, issued_at)
  select 'ELM-' || v_year || lpad(v_week::text, 2, '0') || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 6)),
         h.student_id, coalesce(h.student_name, 'طالب'), h.stage, h.rank, h.weekly_points, v_week, v_year, v_now
  from honor_roll_archives h where h.archived_at = v_now and h.rank <= 3;
  get diagnostics v_certs = row_count;
  update profiles set week_baseline = total_points, weekly_points = 0
    where weekly_points <> 0 or week_baseline <> total_points;
  return json_build_object('archived', v_count, 'certificates', v_certs, 'week', v_week, 'year', v_year);
end; $$;
revoke all on function public.admin_archive_week() from public, anon;
grant execute on function public.admin_archive_week() to authenticated;

-- ملخص الطالب: شهاداته + ميدالياته + الشارة
create or replace function public.get_my_honors()
returns json language sql stable security definer set search_path to 'public' as $$
  select json_build_object(
    'streak', public.honor_streak(auth.uid()),
    'gold',   (select count(*) from student_certificates c where c.student_id = auth.uid() and not c.revoked and c.rank = 1),
    'silver', (select count(*) from student_certificates c where c.student_id = auth.uid() and not c.revoked and c.rank = 2),
    'bronze', (select count(*) from student_certificates c where c.student_id = auth.uid() and not c.revoked and c.rank = 3),
    'certificates', coalesce((select json_agg(row_to_json(x) order by x.issued_at desc) from (
        select c.cert_no, c.student_name, c.stage, c.rank, c.weekly_points, c.week_number, c.year, c.issued_at
        from student_certificates c where c.student_id = auth.uid() and not c.revoked) x), '[]'::json)
  );
$$;
grant execute on function public.get_my_honors() to authenticated;

-- التحقق من الشهادة برقمها (متاح للجميع)
create or replace function public.verify_certificate(p_no text)
returns table(cert_no text, student_name text, stage text, rank int, weekly_points int, week_number int, year int, issued_at timestamptz, revoked boolean)
language sql stable security definer set search_path to 'public' as $$
  select c.cert_no, c.student_name, c.stage, c.rank, c.weekly_points, c.week_number, c.year, c.issued_at, c.revoked
  from student_certificates c where c.cert_no = upper(trim(p_no)) limit 1;
$$;
grant execute on function public.verify_certificate(text) to anon, authenticated;
revoke execute on function public.get_my_honors() from public, anon;
grant execute on function public.get_my_honors() to authenticated;
