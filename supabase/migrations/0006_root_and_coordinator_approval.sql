-- ============================================================================
-- CampusBlood - 0006_root_and_coordinator_approval.sql
-- Adds 'root' role, coordinator sign-up approval workflow (pending/approved/rejected),
-- and cross-organization oversight RLS policies for root.
-- ============================================================================

-- 1. Extend public.profiles for root + approval workflow
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check CHECK (role IN ('admin', 'root'));

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email text NULL,
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'approved'
    CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  ADD COLUMN IF NOT EXISTS approved_by uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_profiles_role_approval
  ON public.profiles (role, approval_status, created_at DESC);

-- 2. Update is_admin() so ONLY approved admins/root pass RLS
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.profiles p
     WHERE p.id = auth.uid()
       AND p.role IN ('admin', 'root')
       AND p.approval_status = 'approved'
  );
$$;

-- 3. Add is_root() helper (SECURITY DEFINER with empty search_path)
CREATE OR REPLACE FUNCTION public.is_root()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.profiles p
     WHERE p.id = auth.uid()
       AND p.role = 'root'
       AND p.approval_status = 'approved'
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_root() FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.is_root() TO authenticated, service_role;

-- 4. Update current_admin_org_id() to require approved status
CREATE OR REPLACE FUNCTION public.current_admin_org_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.organization_id
    FROM public.profiles p
   WHERE p.id = auth.uid()
     AND p.role IN ('admin', 'root')
     AND p.approval_status = 'approved'
   LIMIT 1;
$$;

-- 5. Update profiles own-row policy so pending/rejected coordinators can see their status
DROP POLICY IF EXISTS "Admins can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid());

-- 6. Root oversight RLS policies across ALL organizations
CREATE POLICY "Root can view all profiles"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (public.is_root());

CREATE POLICY "Root can update coordinator approval status"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (public.is_root() AND role = 'admin')
  WITH CHECK (public.is_root() AND role = 'admin');

GRANT UPDATE ON public.profiles TO authenticated;

CREATE POLICY "Root can view all donors"
  ON public.donors
  FOR SELECT
  TO authenticated
  USING (public.is_root());

CREATE POLICY "Root can update all donors"
  ON public.donors
  FOR UPDATE
  TO authenticated
  USING (public.is_root())
  WITH CHECK (public.is_root());

CREATE POLICY "Root can delete all donors"
  ON public.donors
  FOR DELETE
  TO authenticated
  USING (public.is_root());

CREATE POLICY "Root can view all blood requests"
  ON public.blood_requests
  FOR SELECT
  TO authenticated
  USING (public.is_root());

CREATE POLICY "Root can update all blood requests"
  ON public.blood_requests
  FOR UPDATE
  TO authenticated
  USING (public.is_root())
  WITH CHECK (public.is_root());

CREATE POLICY "Root can view all request responses"
  ON public.request_responses
  FOR SELECT
  TO authenticated
  USING (public.is_root());

CREATE POLICY "Root can view all notification logs"
  ON public.notification_log
  FOR SELECT
  TO authenticated
  USING (public.is_root());

CREATE POLICY "Root can view all device tokens"
  ON public.device_tokens
  FOR SELECT
  TO authenticated
  USING (public.is_root());
