-- ============================================================
-- ROLLBACK for exam-security-hardening.sql
-- Restores direct client writes on student_results/student_answers
-- and full SELECT on public.options. Captured from live state
-- (pg_policies + information_schema.role_table_grants) 2026-11-30.
-- ============================================================

DROP FUNCTION IF EXISTS public.submit_exam(uuid, jsonb);
DROP FUNCTION IF EXISTS public.get_exam_review(uuid);
DROP FUNCTION IF EXISTS public.admin_get_exam_questions(uuid);

-- Restore full-column SELECT on options
REVOKE SELECT (id, question_id, option_text) ON public.options FROM authenticated, anon;
GRANT SELECT ON public.options TO authenticated, anon;

-- Restore table-level write grants
GRANT INSERT, UPDATE, DELETE ON public.student_results TO authenticated, anon;
GRANT INSERT, UPDATE, DELETE ON public.student_answers TO authenticated, anon;

-- Restore the dropped policies (exact definitions captured from pg_policies)
CREATE POLICY "Allow students to insert their results" ON public.student_results
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = student_id);
CREATE POLICY "Allow students to update their results" ON public.student_results
  FOR UPDATE TO authenticated USING (auth.uid() = student_id);
CREATE POLICY "Students can insert their own answers" ON public.student_answers
  FOR INSERT TO public WITH CHECK (auth.uid() = student_id);

SELECT pg_notify('pgrst', 'reload schema');

-- Rollback of the admins roster follow-up: restore self-only read
DROP POLICY IF EXISTS admins_select_admin ON public.admins;
CREATE POLICY admins_select_own ON public.admins
  FOR SELECT TO authenticated USING (auth.uid() = id);
