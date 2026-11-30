-- ============================================================
-- Essay (مقالي) manual grading support (2026-11-30)
-- 1) submit_exam now stores essay answers as "pending grading"
--    (points_awarded NULL) and scores the MCQ part only; the
--    essay part joins the final score after manual grading.
-- 2) admin_essay_exams / admin_essay_submissions /
--    admin_grade_essay give admins the manual grading workflow
--    (SECURITY DEFINER, admin-only via is_admin()).
-- Rollback: see essay-grading-rollback.sql
-- ============================================================

-- ---------- 1) submit_exam: حفظ إجابة المقالي بانتظار التصحيح ----------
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
  v_essay_total int;
  v_mcq_total int;
  v_correct int := 0;
  v_score int;
  v_answer jsonb;
  v_qid uuid;
  v_opt uuid;
  v_essay text;
  v_qtype text;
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

  SELECT count(*), count(*) FILTER (WHERE question_type = 'essay')
    INTO v_total, v_essay_total
    FROM questions WHERE exam_id = p_exam_id;
  v_mcq_total := v_total - v_essay_total;

  IF p_answers IS NOT NULL AND jsonb_typeof(p_answers) = 'array' THEN
    FOR v_answer IN SELECT * FROM jsonb_array_elements(p_answers) LOOP
      v_qid := nullif(v_answer->>'question_id', '')::uuid;
      IF v_qid IS NULL THEN
        CONTINUE;
      END IF;
      -- تأكد أن السؤال تابع لهذا الامتحان فعلاً وخد نوعه
      SELECT question_type INTO v_qtype FROM questions WHERE id = v_qid AND exam_id = p_exam_id;
      IF NOT FOUND THEN
        CONTINUE;
      END IF;

      IF v_qtype = 'essay' THEN
        -- سؤال مقالي: يُحفظ نص الإجابة ويبقى بانتظار التصحيح اليدوي
        v_essay := nullif(btrim(coalesce(v_answer->>'essay_answer', '')), '');
        INSERT INTO student_answers (student_id, exam_id, question_id, essay_answer, points_awarded)
        VALUES (v_student, p_exam_id, v_qid, v_essay, NULL);
      ELSE
        v_opt := nullif(v_answer->>'selected_option_id', '')::uuid;
        INSERT INTO student_answers (student_id, exam_id, question_id, selected_option_id)
        VALUES (v_student, p_exam_id, v_qid, v_opt);
        IF v_opt IS NOT NULL AND EXISTS (
          SELECT 1 FROM options WHERE id = v_opt AND question_id = v_qid AND is_correct
        ) THEN
          v_correct := v_correct + 1;
        END IF;
      END IF;
    END LOOP;
  END IF;

  -- الدرجة الفورية على أسئلة الاختيارات فقط؛ المقالي يدخل الدرجة بعد التصحيح
  v_score := CASE WHEN v_mcq_total > 0 THEN round(v_correct::numeric / v_mcq_total * 100)::int ELSE 0 END;

  INSERT INTO student_results (student_id, exam_id, score, submission_date)
  VALUES (v_student, p_exam_id, v_score, now());

  RETURN jsonb_build_object('score', v_score, 'correct', v_correct, 'total', v_mcq_total, 'pending_essays', v_essay_total);
END;
$$;

-- ---------- 2) admin_essay_exams: الامتحانات اللي فيها أسئلة مقالية وعدّاد المعلق ----------
CREATE OR REPLACE FUNCTION public.admin_essay_exams()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_admin';
  END IF;

  RETURN coalesce((
    SELECT jsonb_agg(row_to_json(t)) FROM (
      SELECT
        e.id AS exam_id,
        e.title AS exam_title,
        c.title AS course_title,
        count(DISTINCT q.id) AS essay_questions,
        count(DISTINCT sa.id) FILTER (WHERE sa.points_awarded IS NULL) AS pending_count,
        count(DISTINCT sa.id) FILTER (WHERE sa.points_awarded IS NOT NULL) AS graded_count
      FROM exams e
      JOIN questions q ON q.exam_id = e.id AND q.question_type = 'essay'
      LEFT JOIN courses c ON c.id = e.course_id
      LEFT JOIN student_answers sa ON sa.question_id = q.id
      GROUP BY e.id, e.title, c.title
      ORDER BY pending_count DESC, e.title
    ) t
  ), '[]'::jsonb);
END;
$$;

-- ---------- 3) admin_essay_submissions: إجابات المقالي لامتحان معين ----------
CREATE OR REPLACE FUNCTION public.admin_essay_submissions(p_exam_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_admin';
  END IF;

  RETURN coalesce((
    SELECT jsonb_agg(row_to_json(t)) FROM (
      SELECT
        sa.id AS answer_id,
        sa.student_id,
        p.full_name AS student_name,
        p.student_code,
        q.id AS question_id,
        q.question_text,
        q.points,
        sa.essay_answer,
        sa.points_awarded
      FROM student_answers sa
      JOIN questions q ON q.id = sa.question_id AND q.question_type = 'essay'
      LEFT JOIN profiles p ON p.id = sa.student_id
      WHERE sa.exam_id = p_exam_id
      ORDER BY (sa.points_awarded IS NULL) DESC, q.created_at, p.full_name
    ) t
  ), '[]'::jsonb);
END;
$$;

-- ---------- 4) admin_grade_essay: اعتماد درجة مقالي + إعادة حساب النتيجة ----------
CREATE OR REPLACE FUNCTION public.admin_grade_essay(p_answer_id uuid, p_points int)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_answer student_answers%ROWTYPE;
  v_q questions%ROWTYPE;
  v_awarded int;
  v_mcq_total int;
  v_correct int;
  v_graded int;
  v_credit numeric;
  v_denom int;
  v_score int;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_admin';
  END IF;

  SELECT * INTO v_answer FROM student_answers WHERE id = p_answer_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'answer_not_found';
  END IF;

  SELECT * INTO v_q FROM questions WHERE id = v_answer.question_id;
  IF NOT FOUND OR v_q.question_type <> 'essay' THEN
    RAISE EXCEPTION 'not_essay_question';
  END IF;

  v_awarded := greatest(0, least(coalesce(p_points, 0), greatest(v_q.points, 0)));

  UPDATE student_answers
  SET points_awarded = v_awarded
  WHERE id = p_answer_id;

  -- إعادة حساب درجة الطالب: الاختيارات + المقالي المصحّح فقط في المقام
  SELECT count(*) INTO v_mcq_total
    FROM questions
    WHERE exam_id = v_answer.exam_id AND question_type <> 'essay';

  SELECT count(*) INTO v_correct
    FROM student_answers sa
    JOIN options o ON o.id = sa.selected_option_id AND o.is_correct
    WHERE sa.student_id = v_answer.student_id AND sa.exam_id = v_answer.exam_id;

  SELECT count(*),
         coalesce(sum(least(sa.points_awarded, q.points)::numeric / greatest(q.points, 1)), 0)
    INTO v_graded, v_credit
    FROM student_answers sa
    JOIN questions q ON q.id = sa.question_id AND q.question_type = 'essay'
    WHERE sa.student_id = v_answer.student_id AND sa.exam_id = v_answer.exam_id
      AND sa.points_awarded IS NOT NULL;

  v_denom := v_mcq_total + v_graded;
  v_score := CASE WHEN v_denom > 0 THEN round((v_correct + v_credit) / v_denom * 100)::int ELSE 0 END;

  UPDATE student_results SET score = v_score
  WHERE student_id = v_answer.student_id AND exam_id = v_answer.exam_id;

  RETURN jsonb_build_object('score', v_score, 'points_awarded', v_awarded);
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_exam(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_essay_exams() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_essay_submissions(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_grade_essay(uuid, int) TO authenticated;

SELECT pg_notify('pgrst', 'reload schema');
