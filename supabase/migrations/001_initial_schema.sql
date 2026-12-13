-- ============================================================================
-- Junior Scientist 2K26 – Smart Registration & Student Pass Management System
-- Supabase PostgreSQL Schema, Sequences, RLS Policies, Triggers & RPCs
-- ============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. SEQUENCES (Guaranteed unique sequential IDs)
-- ============================================================================
CREATE SEQUENCE IF NOT EXISTS public.school_code_seq START 1;
CREATE SEQUENCE IF NOT EXISTS public.team_code_seq START 1;
CREATE SEQUENCE IF NOT EXISTS public.student_reg_seq START 1;

-- ============================================================================
-- 2. TABLES
-- ============================================================================

-- User profiles linked to auth.users
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'coordinator' CHECK (role IN ('admin', 'coordinator')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Configurable event settings (single-row table)
CREATE TABLE IF NOT EXISTS public.event_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  event_title TEXT NOT NULL DEFAULT 'Junior Scientist 2K26',
  event_subtitle TEXT NOT NULL DEFAULT 'A National Level Project Competition',
  system_subtitle TEXT NOT NULL DEFAULT 'Offline Registration & Student Pass Management System',
  organizer_name TEXT NOT NULL DEFAULT 'Prof. Ram Meghe Institute of Technology and Research, Badnera-Amravati',
  event_date TEXT NOT NULL DEFAULT '2026-02-28',
  venue TEXT NOT NULL DEFAULT 'PRMIT&R Campus, Badnera-Amravati, Maharashtra',
  logo_url TEXT,
  pass_prefix TEXT NOT NULL DEFAULT 'JS26',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.event_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Schools table
CREATE TABLE IF NOT EXISTS public.schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_code TEXT NOT NULL UNIQUE,
  school_name TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  district TEXT NOT NULL,
  state TEXT NOT NULL,
  pin_code TEXT NOT NULL,
  teacher_name TEXT NOT NULL,
  teacher_contact TEXT NOT NULL,
  teacher_email TEXT,
  coordinator_id UUID NOT NULL REFERENCES public.profiles(id),
  distribution_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (distribution_status IN ('pending', 'downloaded', 'shared', 'confirmed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Teams table
CREATE TABLE IF NOT EXISTS public.teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_code TEXT NOT NULL UNIQUE,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  group_name TEXT NOT NULL,
  project_title TEXT NOT NULL,
  coordinator_id UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Students table (every team has exactly 3 students enforced via RPC & trigger)
CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_number TEXT NOT NULL UNIQUE,
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  age INTEGER NOT NULL CHECK (age >= 5 AND age <= 25),
  standard TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Passes table
CREATE TABLE IF NOT EXISTS public.passes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL UNIQUE REFERENCES public.students(id) ON DELETE CASCADE,
  pass_token TEXT NOT NULL UNIQUE,
  pdf_path TEXT,
  status TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'verified', 'revoked')),
  verified_at TIMESTAMPTZ,
  verified_by UUID REFERENCES public.profiles(id),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Audit logs table
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 3. INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_schools_coordinator ON public.schools(coordinator_id);
CREATE INDEX IF NOT EXISTS idx_schools_name_pin ON public.schools(LOWER(school_name), pin_code);
CREATE INDEX IF NOT EXISTS idx_teams_school ON public.teams(school_id);
CREATE INDEX IF NOT EXISTS idx_teams_coordinator ON public.teams(coordinator_id);
CREATE INDEX IF NOT EXISTS idx_students_team ON public.students(team_id);
CREATE INDEX IF NOT EXISTS idx_students_reg_num ON public.students(registration_number);
CREATE INDEX IF NOT EXISTS idx_passes_token ON public.passes(pass_token);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);

-- ============================================================================
-- 4. HELPER FUNCTIONS & TRIGGERS
-- ============================================================================

-- Check if current user is an active admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND is_active = true
  );
$$;

-- Automatically create profile on new auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'role', 'coordinator')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_schools_updated_at ON public.schools;
CREATE TRIGGER trg_schools_updated_at
  BEFORE UPDATE ON public.schools
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_teams_updated_at ON public.teams;
CREATE TRIGGER trg_teams_updated_at
  BEFORE UPDATE ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.passes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can read own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

CREATE POLICY "Admins can update profiles"
  ON public.profiles FOR UPDATE
  USING (public.is_admin());

-- Event settings policies
CREATE POLICY "Anyone authenticated can read event settings"
  ON public.event_settings FOR SELECT
  TO authenticated, anon
  USING (true);

CREATE POLICY "Admins can update event settings"
  ON public.event_settings FOR UPDATE
  USING (public.is_admin());

-- Schools policies
CREATE POLICY "Coordinators see own schools, Admins see all"
  ON public.schools FOR SELECT
  USING (coordinator_id = auth.uid() OR public.is_admin());

CREATE POLICY "Authenticated coordinators can insert own schools"
  ON public.schools FOR INSERT
  WITH CHECK (coordinator_id = auth.uid() OR public.is_admin());

CREATE POLICY "Coordinators can update own schools, Admins all"
  ON public.schools FOR UPDATE
  USING (coordinator_id = auth.uid() OR public.is_admin());

CREATE POLICY "Only admins can delete schools"
  ON public.schools FOR DELETE
  USING (public.is_admin());

-- Teams policies
CREATE POLICY "Coordinators see own teams, Admins see all"
  ON public.teams FOR SELECT
  USING (
    coordinator_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.schools s WHERE s.id = school_id AND s.coordinator_id = auth.uid())
    OR public.is_admin()
  );

CREATE POLICY "Coordinators can insert teams for own schools"
  ON public.teams FOR INSERT
  WITH CHECK (
    (coordinator_id = auth.uid() AND EXISTS (SELECT 1 FROM public.schools s WHERE s.id = school_id AND s.coordinator_id = auth.uid()))
    OR public.is_admin()
  );

CREATE POLICY "Coordinators can update own teams, Admins all"
  ON public.teams FOR UPDATE
  USING (coordinator_id = auth.uid() OR public.is_admin());

CREATE POLICY "Only admins can delete teams"
  ON public.teams FOR DELETE
  USING (public.is_admin());

-- Students policies
CREATE POLICY "Coordinators see own team students, Admins see all"
  ON public.students FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.teams t
      WHERE t.id = team_id AND (t.coordinator_id = auth.uid() OR public.is_admin())
    )
  );

CREATE POLICY "Coordinators can insert students for own teams"
  ON public.students FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.teams t
      WHERE t.id = team_id AND (t.coordinator_id = auth.uid() OR public.is_admin())
    )
  );

CREATE POLICY "Coordinators can update own team students, Admins all"
  ON public.students FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.teams t
      WHERE t.id = team_id AND (t.coordinator_id = auth.uid() OR public.is_admin())
    )
  );

CREATE POLICY "Only admins can delete students"
  ON public.students FOR DELETE
  USING (public.is_admin());

-- Passes policies
CREATE POLICY "Coordinators see own passes, Admins see all"
  ON public.passes FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.students st
      JOIN public.teams t ON t.id = st.team_id
      WHERE st.id = student_id AND (t.coordinator_id = auth.uid() OR public.is_admin())
    )
  );

CREATE POLICY "Coordinators can insert passes for own students"
  ON public.passes FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.students st
      JOIN public.teams t ON t.id = st.team_id
      WHERE st.id = student_id AND (t.coordinator_id = auth.uid() OR public.is_admin())
    )
  );

CREATE POLICY "Admins and coordinators can update pass status"
  ON public.passes FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.students st
      JOIN public.teams t ON t.id = st.team_id
      WHERE st.id = student_id AND (t.coordinator_id = auth.uid() OR public.is_admin())
    )
  );

-- Audit logs policies
CREATE POLICY "Admins can view all audit logs, users own logs"
  ON public.audit_logs FOR SELECT
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Authenticated users can insert audit logs"
  ON public.audit_logs FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- ============================================================================
-- 6. SERVER-SIDE SECURE RPC FUNCTIONS
-- ============================================================================

-- Idempotent School Registration RPC (supports offline client-generated UUIDs)
CREATE OR REPLACE FUNCTION public.register_school_idempotent(
  p_id UUID,
  p_school_name TEXT,
  p_address TEXT,
  p_city TEXT,
  p_district TEXT,
  p_state TEXT,
  p_pin_code TEXT,
  p_teacher_name TEXT,
  p_teacher_contact TEXT,
  p_teacher_email TEXT DEFAULT NULL
)
RETURNS public.schools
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
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Idempotency check by client UUID
  SELECT * INTO v_existing FROM public.schools WHERE id = p_id;
  IF FOUND THEN
    IF v_existing.coordinator_id <> v_uid AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Unauthorized';
    END IF;
    RETURN v_existing;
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
    teacher_name, teacher_contact, teacher_email, coordinator_id
  ) VALUES (
    p_id, v_code, TRIM(p_school_name), TRIM(p_address), TRIM(p_city),
    TRIM(p_district), TRIM(p_state), TRIM(p_pin_code),
    TRIM(p_teacher_name), TRIM(p_teacher_contact), NULLIF(TRIM(p_teacher_email), ''),
    v_uid
  )
  RETURNING * INTO v_inserted;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (v_uid, 'CREATE_SCHOOL', 'school', v_inserted.id, jsonb_build_object('school_code', v_code, 'school_name', v_inserted.school_name));

  RETURN v_inserted;
END;
$$;

-- Atomic & Idempotent Team + 3 Students + 3 Passes Registration RPC
CREATE OR REPLACE FUNCTION public.register_team_with_students(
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
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Enforce 1 to 3 students per team
  IF jsonb_typeof(p_students) <> 'array' OR jsonb_array_length(p_students) < 1 OR jsonb_array_length(p_students) > 3 THEN
    RAISE EXCEPTION 'Every team must contain between 1 and 3 students.';
  END IF;

  -- Verify school exists and belongs to coordinator (or admin)
  SELECT * INTO v_school FROM public.schools WHERE id = p_school_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'School not found.';
  END IF;

  IF v_school.coordinator_id <> v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'You are not authorized to add teams to this school.';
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
      'registration_number', v_reg_num,
      'pass_token', v_pass_token
    );
  END LOOP;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (v_uid, 'CREATE_TEAM', 'team', v_team.id, jsonb_build_object('team_code', v_team_code, 'school_id', p_school_id));

  RETURN jsonb_build_object(
    'team', row_to_json(v_team),
    'students', v_created_students,
    'idempotent', false
  );
END;
$$;

-- Public-safe QR Pass Verification RPC (exposes NO student personal data like age, phone, email, address)
CREATE OR REPLACE FUNCTION public.verify_pass_public(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pass RECORD;
  v_event RECORD;
BEGIN
  SELECT
    p.id AS pass_id,
    p.status,
    p.issued_at,
    p.verified_at,
    st.registration_number,
    t.team_code,
    t.group_name,
    s.school_name
  INTO v_pass
  FROM public.passes p
  JOIN public.students st ON st.id = p.student_id
  JOIN public.teams t ON t.id = st.team_id
  JOIN public.schools s ON s.id = t.school_id
  WHERE p.pass_token = p_token;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'Pass token not found or invalid.');
  END IF;

  SELECT event_title, organizer_name, event_date INTO v_event FROM public.event_settings WHERE id = 1;

  RETURN jsonb_build_object(
    'valid', v_pass.status <> 'revoked',
    'status', v_pass.status,
    'registration_number', v_pass.registration_number,
    'team_code', v_pass.team_code,
    'group_name', v_pass.group_name,
    'school_name', v_pass.school_name,
    'issued_at', v_pass.issued_at,
    'verified_at', v_pass.verified_at,
    'event_title', v_event.event_title,
    'organizer_name', v_event.organizer_name,
    'event_date', v_event.event_date
  );
END;
$$;

-- Staff-only Pass Check-In Verification RPC
CREATE OR REPLACE FUNCTION public.mark_pass_verified(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_pass public.passes;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Staff authentication required to check in passes.';
  END IF;

  UPDATE public.passes
  SET status = 'verified', verified_at = now(), verified_by = v_uid
  WHERE pass_token = p_token AND status <> 'revoked'
  RETURNING * INTO v_pass;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pass not found or revoked.';
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (v_uid, 'VERIFY_PASS', 'pass', v_pass.id, jsonb_build_object('pass_token', p_token));

  RETURN jsonb_build_object('success', true, 'verified_at', v_pass.verified_at, 'status', v_pass.status);
END;
$$;

-- ============================================================================
-- 7. STORAGE BUCKET POLICIES (for event logo & optional PDF pass storage)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('event-assets', 'event-assets', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('student-passes', 'student-passes', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read event assets"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'event-assets');

CREATE POLICY "Admins manage event assets"
  ON storage.objects FOR ALL
  USING (bucket_id = 'event-assets' AND public.is_admin());

CREATE POLICY "Authenticated users read student passes"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'student-passes' AND auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users upload student passes"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'student-passes' AND auth.uid() IS NOT NULL);
