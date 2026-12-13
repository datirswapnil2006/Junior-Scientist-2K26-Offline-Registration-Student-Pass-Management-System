-- ============================================================================
-- Migration 002: Public Field-Visit Registration (No Login Required to Submit)
-- Allows field volunteers/students visiting schools to submit registrations
-- without logging in, while keeping all read/export/management locked to Admin.
-- ============================================================================

-- 1. Allow coordinator_id to be NULL for public field-visit submissions
ALTER TABLE public.schools
  ALTER COLUMN coordinator_id DROP NOT NULL;

ALTER TABLE public.teams
  ALTER COLUMN coordinator_id DROP NOT NULL;

-- Track volunteer/coordinator name & phone for public submissions
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS submitted_by_name TEXT,
  ADD COLUMN IF NOT EXISTS submitted_by_phone TEXT;

-- 2. Public Idempotent School Registration RPC (callable by anon & authenticated)
CREATE OR REPLACE FUNCTION public.register_school_public(
  p_id UUID,
  p_school_name TEXT,
  p_address TEXT,
  p_city TEXT,
  p_district TEXT,
  p_state TEXT,
  p_pin_code TEXT,
  p_teacher_name TEXT,
  p_teacher_contact TEXT,
  p_teacher_email TEXT DEFAULT NULL,
  p_submitted_by_name TEXT DEFAULT NULL,
  p_submitted_by_phone TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_existing public.schools;
  v_code TEXT;
  v_inserted public.schools;
BEGIN
  -- Idempotency check by client UUID
  SELECT * INTO v_existing FROM public.schools WHERE id = p_id;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'id', v_existing.id,
      'school_code', v_existing.school_code,
      'school_name', v_existing.school_name,
      'teacher_name', v_existing.teacher_name,
      'idempotent', true
    );
  END IF;

  -- Duplicate school detection (same normalized name + PIN)
  IF EXISTS (
    SELECT 1 FROM public.schools
    WHERE LOWER(TRIM(school_name)) = LOWER(TRIM(p_school_name))
      AND TRIM(pin_code) = TRIM(p_pin_code)
  ) THEN
    RAISE EXCEPTION 'A school with this name and PIN code is already registered.';
  END IF;

  v_code := 'SCH-26-' || LPAD(nextval('public.school_code_seq')::TEXT, 4, '0');

  INSERT INTO public.schools (
    id, school_code, school_name, address, city, district, state, pin_code,
    teacher_name, teacher_contact, teacher_email,
    coordinator_id, submitted_by_name, submitted_by_phone
  ) VALUES (
    p_id, v_code, TRIM(p_school_name), TRIM(p_address), TRIM(p_city),
    TRIM(p_district), TRIM(p_state), TRIM(p_pin_code),
    TRIM(p_teacher_name), TRIM(p_teacher_contact), NULLIF(TRIM(p_teacher_email), ''),
    v_uid, NULLIF(TRIM(p_submitted_by_name), ''), NULLIF(TRIM(p_submitted_by_phone), '')
  )
  RETURNING * INTO v_inserted;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_uid,
    'PUBLIC_CREATE_SCHOOL',
    'school',
    v_inserted.id,
    jsonb_build_object(
      'school_code', v_code,
      'school_name', v_inserted.school_name,
      'submitted_by', COALESCE(NULLIF(TRIM(p_submitted_by_name), ''), 'Public Link')
    )
  );

  RETURN jsonb_build_object(
    'id', v_inserted.id,
    'school_code', v_inserted.school_code,
    'school_name', v_inserted.school_name,
    'teacher_name', v_inserted.teacher_name,
    'idempotent', false
  );
END;
$$;

-- 3. Public Atomic Team + 3 Students + 3 Passes Registration RPC
CREATE OR REPLACE FUNCTION public.register_team_public(
  p_team_id UUID,
  p_school_id UUID,
  p_group_name TEXT,
  p_project_title TEXT,
  p_students JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_school public.schools;
  v_existing_team public.teams;
  v_team public.teams;
  v_team_code TEXT;
  v_prefix TEXT;
  v_student JSONB;
  v_student_id UUID;
  v_reg_num TEXT;
  v_pass_token TEXT;
  v_created_students JSONB := '[]'::JSONB;
BEGIN
  IF jsonb_typeof(p_students) <> 'array' OR jsonb_array_length(p_students) < 1 OR jsonb_array_length(p_students) > 3 THEN
    RAISE EXCEPTION 'Every team must contain between 1 and 3 students.';
  END IF;

  SELECT * INTO v_school FROM public.schools WHERE id = p_school_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'School not found. Please register or sync the school first.';
  END IF;

  -- Idempotency check by client team UUID
  SELECT * INTO v_existing_team FROM public.teams WHERE id = p_team_id;
  IF FOUND THEN
    RETURN jsonb_build_object('team', row_to_json(v_existing_team), 'idempotent', true);
  END IF;

  SELECT COALESCE(pass_prefix, 'JS26') INTO v_prefix FROM public.event_settings WHERE id = 1;
  v_team_code := 'TM-26-' || LPAD(nextval('public.team_code_seq')::TEXT, 4, '0');

  INSERT INTO public.teams (id, team_code, school_id, group_name, project_title, coordinator_id)
  VALUES (p_team_id, v_team_code, p_school_id, TRIM(p_group_name), TRIM(p_project_title), v_uid)
  RETURNING * INTO v_team;

  FOR v_student IN SELECT * FROM jsonb_array_elements(p_students)
  LOOP
    v_student_id := COALESCE(NULLIF(v_student->>'id', '')::UUID, gen_random_uuid());
    v_reg_num := v_prefix || '-' || LPAD(nextval('public.student_reg_seq')::TEXT, 6, '0');
    v_pass_token := replace(gen_random_uuid()::TEXT, '-', '');

    INSERT INTO public.students (id, registration_number, team_id, student_name, age, standard)
    VALUES (
      v_student_id,
      v_reg_num,
      v_team.id,
      TRIM(v_student->>'student_name'),
      (v_student->>'age')::INTEGER,
      TRIM(v_student->>'standard')
    );

    INSERT INTO public.passes (student_id, pass_token, status)
    VALUES (v_student_id, v_pass_token, 'issued');

    v_created_students := v_created_students || jsonb_build_object(
      'id', v_student_id,
      'student_name', TRIM(v_student->>'student_name'),
      'age', (v_student->>'age')::INTEGER,
      'standard', TRIM(v_student->>'standard'),
      'registration_number', v_reg_num,
      'pass_token', v_pass_token
    );
  END LOOP;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_uid,
    'PUBLIC_CREATE_TEAM',
    'team',
    v_team.id,
    jsonb_build_object('team_code', v_team_code, 'school_id', p_school_id)
  );

  RETURN jsonb_build_object(
    'team', row_to_json(v_team),
    'school_name', v_school.school_name,
    'school_code', v_school.school_code,
    'teacher_name', v_school.teacher_name,
    'students', v_created_students,
    'idempotent', false
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.register_school_public TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_team_public TO anon, authenticated;
