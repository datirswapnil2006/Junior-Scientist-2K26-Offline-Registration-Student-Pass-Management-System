-- Migration 005: Add payment_status (paid/unpaid) and fee_amount (₹100 per student) to teams

ALTER TABLE public.teams
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'unpaid'
    CHECK (payment_status IN ('paid', 'unpaid')),
  ADD COLUMN IF NOT EXISTS fee_amount INTEGER NOT NULL DEFAULT 100;

-- Backfill fee_amount for any existing teams based on their student count * 100
UPDATE public.teams t
SET fee_amount = GREATEST((SELECT COUNT(*) FROM public.students s WHERE s.team_id = t.id), 1) * 100;

-- Drop old 5-argument overloads so there is no function ambiguity
DROP FUNCTION IF EXISTS public.register_team_with_students(UUID, UUID, TEXT, TEXT, JSONB);
DROP FUNCTION IF EXISTS public.register_team_public(UUID, UUID, TEXT, TEXT, JSONB);

CREATE OR REPLACE FUNCTION public.register_team_with_students(
  p_team_id UUID,
  p_school_id UUID,
  p_group_name TEXT,
  p_project_title TEXT,
  p_students JSONB,
  p_payment_status TEXT DEFAULT 'unpaid'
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
  v_payment_status TEXT;
  v_fee_amount INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF jsonb_typeof(p_students) <> 'array' OR jsonb_array_length(p_students) < 1 OR jsonb_array_length(p_students) > 3 THEN
    RAISE EXCEPTION 'Every team must contain between 1 and 3 students.';
  END IF;

  v_payment_status := CASE WHEN LOWER(COALESCE(p_payment_status, 'unpaid')) = 'paid' THEN 'paid' ELSE 'unpaid' END;
  v_fee_amount := jsonb_array_length(p_students) * 100;

  SELECT * INTO v_school FROM public.schools WHERE id = p_school_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'School not found.';
  END IF;

  IF v_school.coordinator_id <> v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'You are not authorized to add teams to this school.';
  END IF;

  SELECT * INTO v_existing_team FROM public.teams WHERE id = p_team_id;
  IF FOUND THEN
    RETURN jsonb_build_object('team', row_to_json(v_existing_team), 'idempotent', true);
  END IF;

  SELECT COALESCE(pass_prefix, 'JS26') INTO v_prefix FROM public.event_settings WHERE id = 1;
  v_team_code := 'TM-26-' || LPAD(nextval('public.team_code_seq')::TEXT, 4, '0');

  INSERT INTO public.teams (id, team_code, school_id, group_name, project_title, coordinator_id, payment_status, fee_amount)
  VALUES (p_team_id, v_team_code, p_school_id, TRIM(p_group_name), TRIM(p_project_title), v_uid, v_payment_status, v_fee_amount)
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
      'registration_number', v_reg_num,
      'pass_token', v_pass_token
    );
  END LOOP;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_uid,
    'CREATE_TEAM',
    'team',
    v_team.id,
    jsonb_build_object('team_code', v_team_code, 'school_id', p_school_id, 'payment_status', v_payment_status, 'fee_amount', v_fee_amount)
  );

  RETURN jsonb_build_object(
    'team', row_to_json(v_team),
    'students', v_created_students,
    'idempotent', false
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.register_team_public(
  p_team_id UUID,
  p_school_id UUID,
  p_group_name TEXT,
  p_project_title TEXT,
  p_students JSONB,
  p_payment_status TEXT DEFAULT 'unpaid'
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
  v_payment_status TEXT;
  v_fee_amount INTEGER;
BEGIN
  IF jsonb_typeof(p_students) <> 'array' OR jsonb_array_length(p_students) < 1 OR jsonb_array_length(p_students) > 3 THEN
    RAISE EXCEPTION 'Every team must contain between 1 and 3 students.';
  END IF;

  v_payment_status := CASE WHEN LOWER(COALESCE(p_payment_status, 'unpaid')) = 'paid' THEN 'paid' ELSE 'unpaid' END;
  v_fee_amount := jsonb_array_length(p_students) * 100;

  SELECT * INTO v_school FROM public.schools WHERE id = p_school_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'School not found. Please register or sync the school first.';
  END IF;

  SELECT * INTO v_existing_team FROM public.teams WHERE id = p_team_id;
  IF FOUND THEN
    RETURN jsonb_build_object('team', row_to_json(v_existing_team), 'idempotent', true);
  END IF;

  SELECT COALESCE(pass_prefix, 'JS26') INTO v_prefix FROM public.event_settings WHERE id = 1;
  v_team_code := 'TM-26-' || LPAD(nextval('public.team_code_seq')::TEXT, 4, '0');

  INSERT INTO public.teams (id, team_code, school_id, group_name, project_title, coordinator_id, payment_status, fee_amount)
  VALUES (p_team_id, v_team_code, p_school_id, TRIM(p_group_name), TRIM(p_project_title), v_uid, v_payment_status, v_fee_amount)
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
    jsonb_build_object('team_code', v_team_code, 'school_id', p_school_id, 'payment_status', v_payment_status, 'fee_amount', v_fee_amount)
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

GRANT EXECUTE ON FUNCTION public.register_team_public(UUID, UUID, TEXT, TEXT, JSONB, TEXT) TO anon, authenticated;
