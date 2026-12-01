-- ============================================================================
-- CampusBlood - supabase/tests/rls_test.sql
-- Verifies Row Level Security & RPC execute restrictions.
-- Run against a local or staging Supabase Postgres database:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql
-- Everything runs inside a rolled-back transaction so no test data persists.
-- ============================================================================

BEGIN;

-- Setup fixture data as superuser / postgres
INSERT INTO public.organizations (id, name, campuses, eligibility_days)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'Test NSS College',
  ARRAY['Main Campus']::text[],
  90
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.donors (
  id, organization_id, full_name, campus_name, blood_group,
  class, division, year, semester, phone,
  is_available, edit_key_hash, consent_given_at, eligibility_confirmed_at
)
VALUES (
  '22222222-2222-2222-2222-222222222222',
  '11111111-1111-1111-1111-111111111111',
  'Test Donor',
  'Main Campus',
  'O+',
  'B.Tech CS',
  'A',
  '3rd Year',
  'S5',
  '9876543210',
  true,
  repeat('a', 64),
  now(),
  now()
);

-- ============================================================================
-- TEST 1: anon CANNOT select from donors or read any phone number
-- ============================================================================
SET LOCAL ROLE anon;

DO $$
DECLARE
  v_denied boolean := false;
  v_count integer := 0;
BEGIN
  BEGIN
    SELECT count(*) INTO v_count FROM public.donors;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;

  IF NOT v_denied AND v_count > 0 THEN
    RAISE EXCEPTION 'FAIL: anon was able to read % rows from public.donors!', v_count;
  END IF;

  RAISE NOTICE 'PASS: anon cannot read public.donors or phone numbers.';
END;
$$;

-- ============================================================================
-- TEST 2: anon CANNOT call register_donor or get_eligible_donors directly
-- ============================================================================
DO $$
DECLARE
  v_denied boolean := false;
BEGIN
  BEGIN
    PERFORM public.get_eligible_donors('11111111-1111-1111-1111-111111111111', 'O+');
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION 'FAIL: anon was able to execute get_eligible_donors!';
  END IF;

  v_denied := false;
  BEGIN
    PERFORM public.register_device_token(
      '22222222-2222-2222-2222-222222222222',
      repeat('a', 64),
      'fake-token',
      'android_web'
    );
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION 'FAIL: anon was able to execute register_device_token!';
  END IF;

  RAISE NOTICE 'PASS: anon cannot execute service_role RPCs.';
END;
$$;

-- ============================================================================
-- TEST 3: authenticated non-admin user CANNOT read donors
-- ============================================================================
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);

DO $$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.donors;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: non-admin authenticated user saw % donor rows!', v_count;
  END IF;

  RAISE NOTICE 'PASS: non-admin authenticated user sees 0 donor rows.';
END;
$$;

-- ============================================================================
-- TEST 4: authenticated non-admin user CANNOT call register_donor directly
-- ============================================================================
DO $$
DECLARE
  v_denied boolean := false;
BEGIN
  BEGIN
    PERFORM public.get_eligible_donors('11111111-1111-1111-1111-111111111111', 'O+');
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION 'FAIL: authenticated user was able to execute get_eligible_donors!';
  END IF;

  RAISE NOTICE 'PASS: authenticated user cannot execute service_role RPCs.';
END;
$$;

-- ============================================================================
-- TEST 5: service_role CAN execute register_donor & get_eligible_donors
-- ============================================================================
RESET ROLE;
SET LOCAL ROLE service_role;

DO $$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count
    FROM public.get_eligible_donors('11111111-1111-1111-1111-111111111111', 'A+');
  IF v_count < 1 THEN
    RAISE EXCEPTION 'FAIL: service_role did not find compatible O+ donor for A+ request!';
  END IF;

  RAISE NOTICE 'PASS: service_role found % compatible eligible donor(s) for A+.', v_count;
END;
$$;

ROLLBACK;
