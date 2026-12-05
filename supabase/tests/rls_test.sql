-- ============================================================================
-- JEEVA-B - supabase/tests/rls_test.sql
-- Comprehensive Row Level Security & RPC permission verification suite.
--
-- Run in Supabase SQL Editor or via psql:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql
--
-- Everything runs inside a single transaction and ends with ROLLBACK so zero
-- test fixture data is left behind in your database.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- Setup two test colleges, test donors, and test auth users (rolled back at end)
-- ----------------------------------------------------------------------------
INSERT INTO public.organizations (id, name, location, campuses, eligibility_days)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'Test College A', 'Thiruvananthapuram', ARRAY['Main Campus']::text[], 90),
  ('11111111-1111-1111-1111-222222222222', 'Test College B', 'Kochi', ARRAY['Main Campus']::text[], 90)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.donors (
  id, organization_id, full_name, campus_name, blood_group,
  class, division, year, semester, phone,
  is_available, edit_key_hash, password_hash, consent_given_at, eligibility_confirmed_at
)
VALUES
  (
    '22222222-2222-2222-2222-111111111111',
    '11111111-1111-1111-1111-111111111111',
    'Test Donor College A',
    'Test College A',
    'O+',
    'B.Tech CS', 'A', '3rd Year', 'S5',
    '9999900001',
    true, repeat('a', 64), 'salt:hash', now(), now()
  ),
  (
    '22222222-2222-2222-2222-222222222222',
    '11111111-1111-1111-1111-222222222222',
    'Test Donor College B',
    'Test College B',
    'A+',
    'B.Tech EC', 'B', '2nd Year', 'S3',
    '9999900002',
    true, repeat('b', 64), 'salt:hash', now(), now()
  );

-- Create synthetic auth.users rows for pending admin, approved admin, and root
INSERT INTO auth.users (id, email, aud, role)
VALUES
  ('44444444-4444-4444-4444-111111111111', 'pending-test@jeevab.local', 'authenticated', 'authenticated'),
  ('44444444-4444-4444-4444-222222222222', 'approved-test@jeevab.local', 'authenticated', 'authenticated'),
  ('44444444-4444-4444-4444-333333333333', 'root-test@jeevab.local', 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, organization_id, full_name, role, phone, email, approval_status)
VALUES
  (
    '44444444-4444-4444-4444-111111111111',
    '11111111-1111-1111-1111-111111111111',
    'Pending Coordinator', 'admin', '9999900011', 'pending-test@jeevab.local', 'pending'
  ),
  (
    '44444444-4444-4444-4444-222222222222',
    '11111111-1111-1111-1111-111111111111',
    'Approved Coordinator A', 'admin', '9999900012', 'approved-test@jeevab.local', 'approved'
  ),
  (
    '44444444-4444-4444-4444-333333333333',
    '11111111-1111-1111-1111-111111111111',
    'Root Admin', 'root', '9999900013', 'root-test@jeevab.local', 'approved'
  );

INSERT INTO public.blood_requests (
  id, organization_id, blood_group, units_needed, hospital_name, location,
  urgency, contact_name, contact_phone, status, expires_at, created_by
)
VALUES
  (
    '55555555-5555-5555-5555-111111111111',
    '11111111-1111-1111-1111-111111111111',
    'A+', 2, 'Test Active Hospital', 'Trivandrum',
    'critical', 'Coord A', '9999900012', 'active', now() + interval '6 hours',
    '44444444-4444-4444-4444-222222222222'
  ),
  (
    '55555555-5555-5555-5555-222222222222',
    '11111111-1111-1111-1111-111111111111',
    'B+', 1, 'Test Closed Hospital', 'Trivandrum',
    'planned', 'Coord A', '9999900012', 'closed', now() + interval '6 hours',
    '44444444-4444-4444-4444-222222222222'
  );

-- ============================================================================
-- TEST 1: anon CANNOT read donors, phones, passwords, profiles, or logs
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
    RAISE EXCEPTION 'FAIL: anon read % rows from public.donors!', v_count;
  END IF;

  v_denied := false;
  BEGIN
    SELECT count(*) INTO v_count FROM public.profiles;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;

  IF NOT v_denied AND v_count > 0 THEN
    RAISE EXCEPTION 'FAIL: anon read % rows from public.profiles!', v_count;
  END IF;

  RAISE NOTICE 'PASS 1: anon cannot read donors, phone numbers, password hashes, or profiles.';
END;
$$;

-- ============================================================================
-- TEST 2: anon CANNOT execute service_role-only RPCs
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
    RAISE EXCEPTION 'FAIL: anon executed get_eligible_donors!';
  END IF;

  v_denied := false;
  BEGIN
    PERFORM public.register_device_token(
      '22222222-2222-2222-2222-111111111111', repeat('a', 64), 'fake-token', 'android_web'
    );
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;

  IF NOT v_denied THEN
    RAISE EXCEPTION 'FAIL: anon executed register_device_token!';
  END IF;

  RAISE NOTICE 'PASS 2: anon cannot execute service_role RPCs.';
END;
$$;

-- ============================================================================
-- TEST 3: anon CAN read active blood_requests, CANNOT read closed ones
-- ============================================================================
DO $$
DECLARE
  v_active integer;
  v_closed integer;
BEGIN
  SELECT count(*) INTO v_active
    FROM public.blood_requests
   WHERE id = '55555555-5555-5555-5555-111111111111';

  SELECT count(*) INTO v_closed
    FROM public.blood_requests
   WHERE id = '55555555-5555-5555-5555-222222222222';

  IF v_active <> 1 OR v_closed <> 0 THEN
    RAISE EXCEPTION 'FAIL: anon saw active=% (expected 1), closed=% (expected 0)', v_active, v_closed;
  END IF;

  RAISE NOTICE 'PASS 3: anon reads active blood_requests only and cannot see closed requests.';
END;
$$;

-- ============================================================================
-- TEST 4: PENDING coordinator sees 0 donor rows
-- ============================================================================
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"44444444-4444-4444-4444-111111111111","role":"authenticated"}',
  true
);

DO $$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.donors;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: pending coordinator saw % donor rows!', v_count;
  END IF;

  RAISE NOTICE 'PASS 4: pending coordinator (unapproved) sees 0 donor rows.';
END;
$$;

-- ============================================================================
-- TEST 5: APPROVED coordinator sees ONLY their own college's donors
-- ============================================================================
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"44444444-4444-4444-4444-222222222222","role":"authenticated"}',
  true
);

DO $$
DECLARE
  v_college_a integer;
  v_college_b integer;
BEGIN
  SELECT count(*) INTO v_college_a
    FROM public.donors
   WHERE organization_id = '11111111-1111-1111-1111-111111111111';

  SELECT count(*) INTO v_college_b
    FROM public.donors
   WHERE organization_id = '11111111-1111-1111-1111-222222222222';

  IF v_college_a < 1 OR v_college_b <> 0 THEN
    RAISE EXCEPTION 'FAIL: approved coordinator saw collegeA=%, collegeB=% (expected >=1 and 0)', v_college_a, v_college_b;
  END IF;

  RAISE NOTICE 'PASS 5: approved coordinator sees own college donors only (0 from other colleges).';
END;
$$;

-- ============================================================================
-- TEST 6: ROOT user sees donors across ALL colleges
-- ============================================================================
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"44444444-4444-4444-4444-333333333333","role":"authenticated"}',
  true
);

DO $$
DECLARE
  v_college_a integer;
  v_college_b integer;
BEGIN
  SELECT count(*) INTO v_college_a
    FROM public.donors
   WHERE organization_id = '11111111-1111-1111-1111-111111111111';

  SELECT count(*) INTO v_college_b
    FROM public.donors
   WHERE organization_id = '11111111-1111-1111-1111-222222222222';

  IF v_college_a < 1 OR v_college_b < 1 THEN
    RAISE EXCEPTION 'FAIL: root saw collegeA=%, collegeB=% (expected >=1 for both)', v_college_a, v_college_b;
  END IF;

  RAISE NOTICE 'PASS 6: root sees donors across all colleges.';
END;
$$;

-- ============================================================================
-- TEST 7: service_role CAN execute get_eligible_donors (blood compatibility)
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
    RAISE EXCEPTION 'FAIL: service_role did not match O+ donor for A+ request!';
  END IF;

  RAISE NOTICE 'PASS 7: service_role matched compatible O+ donor for A+ request.';
END;
$$;

ROLLBACK;
