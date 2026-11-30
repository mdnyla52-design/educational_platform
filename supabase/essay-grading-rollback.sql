-- ============================================================
-- Rollback for essay-grading.sql (2026-11-30)
-- Restores the exam-security-hardening version of submit_exam
-- (MCQ-only answers, score over all questions) and drops the
-- admin essay-grading functions. Essay answers already stored
-- stay in student_answers; no data is deleted.
-- ============================================================

DROP FUNCTION IF EXISTS public.admin_essay_exams();
DROP FUNCTION IF EXISTS public.admin_essay_submissions(uuid);
DROP FUNCTION IF EXISTS public.admin_grade_essay(uuid, int);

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

  IF NOT EXISTS (
    SELECT 1 FROM course_subscriptions
    WHERE student_id = v_student AND course_id = v_course_id
  ) THEN
    RAISE EXCEPTION 'not_subscribed';
  END IF;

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

GRANT EXECUTE ON FUNCTION public.submit_exam(uuid, jsonb) TO authenticated;

SELECT pg_notify('pgrst', 'reload schema');
