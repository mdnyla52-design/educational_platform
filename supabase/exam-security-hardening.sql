-- ============================================================
-- Exam security hardening (2026-11-30)
-- 1) Students can no longer write student_results/student_answers
--    directly (score forging via API). Writes go through the
--    SECURITY DEFINER RPC submit_exam, which grades server-side.
-- 2) options.is_correct is no longer readable by client roles
--    (anon/authenticated). Review answers come from get_exam_review
--    only AFTER the student has a submitted result.
-- 3) admin_get_exam_questions restores the admin dashboard's
--    question/option editing (admins only).
-- Rollback: see exam-security-hardening-rollback.sql
-- ============================================================

-- ---------- 1) Block direct client writes on results/answers ----------
DROP POLICY IF EXISTS "Allow students to insert their results" ON public.student_results;
DROP POLICY IF EXISTS "Allow students to update their results" ON public.student_results;
DROP POLICY IF EXISTS "Students can insert their own answers" ON public.student_answers;

REVOKE INSERT, UPDATE, DELETE ON public.student_results FROM authenticated, anon;
REVOKE INSERT, UPDATE, DELETE ON public.student_answers FROM authenticated, anon;

-- ---------- 2) Hide is_correct from client roles ----------
REVOKE SELECT ON public.options FROM authenticated, anon;
GRANT SELECT (id, question_id, option_text) ON public.options TO authenticated, anon;

-- ---------- 3) submit_exam: subscription gate + single attempt + server-side grading ----------
CREATE OR REPLACE FUNCTION public.submit_exam(p_exam_id uuid, p_answers jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student uuid := auth.uid();
  v_course_id bigint;
  v_total int;
  v_correct int := 0;
  v_score int;
  v_answer jsonb;
  v_qid uuid;
  v_opt uuid;
BEGIN
  IF v_student IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT course_id INTO v_course_id FROM exams WHERE id = p_exam_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'exam_not_found';
  END IF;

  -- الامتحان متاح فقط للمشتركين في الكورس
  IF NOT EXISTS (
    SELECT 1 FROM course_subscriptions
    WHERE student_id = v_student AND course_id = v_course_id
  ) THEN
    RAISE EXCEPTION 'not_subscribed';
  END IF;

  -- محاولة واحدة فقط لكل طالب
  IF EXISTS (
    SELECT 1 FROM student_results
    WHERE student_id = v_student AND exam_id = p_exam_id
  ) THEN
    RAISE EXCEPTION 'already_submitted';
  END IF;

  SELECT count(*) INTO v_total FROM questions WHERE exam_id = p_exam_id;

  IF p_answers IS NOT NULL AND jsonb_typeof(p_answers) = 'array' THEN
    FOR v_answer IN SELECT * FROM jsonb_array_elements(p_answers) LOOP
      v_qid := nullif(v_answer->>'question_id', '')::uuid;
      v_opt := nullif(v_answer->>'selected_option_id', '')::uuid;
      IF v_qid IS NULL THEN
        CONTINUE;
      END IF;
      -- تأكد أن السؤال تابع لهذا الامتحان فعلاً
      IF NOT EXISTS (SELECT 1 FROM questions WHERE id = v_qid AND exam_id = p_exam_id) THEN
        CONTINUE;
      END IF;
      INSERT INTO student_answers (student_id, exam_id, question_id, selected_option_id)
      VALUES (v_student, p_exam_id, v_qid, v_opt);
      IF v_opt IS NOT NULL AND EXISTS (
        SELECT 1 FROM options WHERE id = v_opt AND question_id = v_qid AND is_correct
      ) THEN
        v_correct := v_correct + 1;
      END IF;
    END LOOP;
  END IF;

  v_score := CASE WHEN v_total > 0 THEN round(v_correct::numeric / v_total * 100)::int ELSE 0 END;

  INSERT INTO student_results (student_id, exam_id, score, submission_date)
  VALUES (v_student, p_exam_id, v_score, now());

  RETURN jsonb_build_object('score', v_score, 'correct', v_correct, 'total', v_total);
END;
$$;

-- ---------- 4) get_exam_review: الإجابات الصحيحة متاحة فقط بعد تسليم الامتحان ----------
CREATE OR REPLACE FUNCTION public.get_exam_review(p_exam_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student uuid := auth.uid();
BEGIN
  IF v_student IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM student_results
    WHERE student_id = v_student AND exam_id = p_exam_id
  ) AND NOT EXISTS (
    SELECT 1 FROM admins WHERE id = v_student
  ) THEN
    RAISE EXCEPTION 'not_submitted';
  END IF;

  RETURN (
    SELECT jsonb_build_object(
      'exam_title', e.title,
      'questions', coalesce((
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', q.id,
            'question_text', q.question_text,
            'passage', q.passage,
            'points', q.points,
            'question_type', q.question_type,
            'created_at', q.created_at,
            'options', coalesce((
              SELECT jsonb_agg(jsonb_build_object(
                'id', o.id,
                'option_text', o.option_text,
                'is_correct', o.is_correct
              ))
              FROM options o WHERE o.question_id = q.id
            ), '[]'::jsonb),
            'answer', (
              SELECT jsonb_build_object(
                'selected_option_id', sa.selected_option_id,
                'essay_answer', sa.essay_answer,
                'points_awarded', sa.points_awarded
              )
              FROM student_answers sa
              WHERE sa.student_id = v_student
                AND sa.exam_id = p_exam_id
                AND sa.question_id = q.id
              LIMIT 1
            )
          )
          ORDER BY q.created_at
        )
        FROM questions q WHERE q.exam_id = p_exam_id
      ), '[]'::jsonb)
    )
    FROM exams e WHERE e.id = p_exam_id
  );
END;
$$;

-- ---------- 5) admin_get_exam_questions: لوحة الأدمن تقرأ الأسئلة بإجاباتها ----------
CREATE OR REPLACE FUNCTION public.admin_get_exam_questions(p_exam_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM admins WHERE id = auth.uid()) THEN
    RAISE EXCEPTION 'not_admin';
  END IF;

  RETURN coalesce((
    SELECT jsonb_agg(
      to_jsonb(q) || jsonb_build_object(
        'options', coalesce((
          SELECT jsonb_agg(to_jsonb(o)) FROM options o WHERE o.question_id = q.id
        ), '[]'::jsonb)
      )
      ORDER BY q.created_at
    )
    FROM questions q WHERE q.exam_id = p_exam_id
  ), '[]'::jsonb);
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_exam(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_exam_review(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_exam_questions(uuid) TO authenticated;

SELECT pg_notify('pgrst', 'reload schema');

-- Follow-up (2026-11-30): admins roster readable by any admin (was self-only,
-- which broke the admin-management list and the admins stat card)
DROP POLICY IF EXISTS admins_select_own ON public.admins;
CREATE POLICY admins_select_admin ON public.admins
  FOR SELECT TO authenticated USING (is_admin());
