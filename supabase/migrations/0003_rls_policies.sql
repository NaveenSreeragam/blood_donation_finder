-- ============================================================================
-- CampusBlood - 0003_rls_policies.sql
-- Row Level Security for all tables.
-- Key rule: anon and non-admin authenticated users can NEVER read, update, or
-- delete donors or any phone numbers. All public writes go through server-side
-- API routes calling service_role RPCs.
-- ============================================================================

-- 1. Admin helper functions (SECURITY DEFINER with empty search_path)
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
       AND p.role = 'admin'
  );
$$;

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
     AND p.role = 'admin'
   LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.current_admin_org_id() FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.current_admin_org_id() TO authenticated, service_role;

-- 2. Enable RLS on every table
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blood_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registration_rate_limits ENABLE ROW LEVEL SECURITY;

-- 3. Tighten table-level privileges for anon
REVOKE ALL ON public.donors FROM anon;
REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.request_responses FROM anon;
REVOKE ALL ON public.device_tokens FROM anon;
REVOKE ALL ON public.notification_log FROM anon;
REVOKE ALL ON public.audit_log FROM anon;
REVOKE ALL ON public.registration_rate_limits FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.blood_requests FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.organizations FROM anon;

GRANT SELECT ON public.blood_requests TO anon;
GRANT SELECT ON public.organizations TO anon;

-- Tighten privileges for authenticated (RLS enforces admin-only access on these tables)
REVOKE ALL ON public.registration_rate_limits FROM authenticated;
REVOKE INSERT ON public.donors FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.audit_log FROM authenticated;

GRANT SELECT ON public.organizations TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.donors TO authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.blood_requests TO authenticated;
GRANT SELECT ON public.request_responses TO authenticated;
GRANT SELECT ON public.device_tokens TO authenticated;
GRANT SELECT ON public.notification_log TO authenticated;
GRANT SELECT ON public.audit_log TO authenticated;

-- Ensure service_role has full access to all tables and sequences
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- 4. Policies: organizations (public config only, no PII)
CREATE POLICY "Public can read organizations config"
  ON public.organizations
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- 5. Policies: donors (authenticated admins ONLY, scoped to organization)
CREATE POLICY "Admins can view donors in their organization"
  ON public.donors
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    AND organization_id = public.current_admin_org_id()
  );

CREATE POLICY "Admins can update donors in their organization"
  ON public.donors
  FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    AND organization_id = public.current_admin_org_id()
  )
  WITH CHECK (
    public.is_admin()
    AND organization_id = public.current_admin_org_id()
  );

CREATE POLICY "Admins can delete donors in their organization"
  ON public.donors
  FOR DELETE
  TO authenticated
  USING (
    public.is_admin()
    AND organization_id = public.current_admin_org_id()
  );

-- 6. Policies: profiles (admins can view their own profile)
CREATE POLICY "Admins can view own profile"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid() AND role = 'admin');

-- 7. Policies: blood_requests
-- Active requests are readable by everyone (contain no donor data)
CREATE POLICY "Public can view active blood requests"
  ON public.blood_requests
  FOR SELECT
  TO anon, authenticated
  USING (status = 'active');

CREATE POLICY "Admins can view all blood requests in their organization"
  ON public.blood_requests
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    AND organization_id = public.current_admin_org_id()
  );

CREATE POLICY "Admins can create blood requests in their organization"
  ON public.blood_requests
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    AND organization_id = public.current_admin_org_id()
    AND created_by = auth.uid()
  );

CREATE POLICY "Admins can update blood requests in their organization"
  ON public.blood_requests
  FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    AND organization_id = public.current_admin_org_id()
  )
  WITH CHECK (
    public.is_admin()
    AND organization_id = public.current_admin_org_id()
  );

-- 8. Policies: request_responses (admins only)
CREATE POLICY "Admins can view responses for their organization requests"
  ON public.request_responses
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    AND EXISTS (
      SELECT 1
        FROM public.blood_requests br
       WHERE br.id = request_responses.request_id
         AND br.organization_id = public.current_admin_org_id()
    )
  );

-- 9. Policies: device_tokens (admins only)
CREATE POLICY "Admins can view device tokens for their organization donors"
  ON public.device_tokens
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    AND EXISTS (
      SELECT 1
        FROM public.donors d
       WHERE d.id = device_tokens.donor_id
         AND d.organization_id = public.current_admin_org_id()
    )
  );

-- 10. Policies: notification_log (admins only)
CREATE POLICY "Admins can view notification logs for their organization"
  ON public.notification_log
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    AND EXISTS (
      SELECT 1
        FROM public.donors d
       WHERE d.id = notification_log.donor_id
         AND d.organization_id = public.current_admin_org_id()
    )
  );

-- 11. Policies: audit_log (admins only)
CREATE POLICY "Admins can view audit logs"
  ON public.audit_log
  FOR SELECT
  TO authenticated
  USING (public.is_admin());
