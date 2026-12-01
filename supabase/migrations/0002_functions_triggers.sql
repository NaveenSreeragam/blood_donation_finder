-- ============================================================================
-- CampusBlood - 0002_functions_triggers.sql
-- Blood compatibility, eligibility, triggers, audit logging, and server-only RPCs.
-- Every SECURITY DEFINER function sets search_path = '' and uses schema-qualified
-- identifiers. All operational RPCs are revoked from PUBLIC/anon/authenticated
-- and granted ONLY to service_role.
-- ============================================================================

-- 1. Blood compatibility matching (pure immutable function)
CREATE OR REPLACE FUNCTION public.compatible_donor_blood_groups(
  req_group public.blood_group_enum
)
RETURNS public.blood_group_enum[]
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE req_group
    WHEN 'A+'  THEN ARRAY['A+', 'A-', 'O+', 'O-']::public.blood_group_enum[]
    WHEN 'A-'  THEN ARRAY['A-', 'O-']::public.blood_group_enum[]
    WHEN 'B+'  THEN ARRAY['B+', 'B-', 'O+', 'O-']::public.blood_group_enum[]
    WHEN 'B-'  THEN ARRAY['B-', 'O-']::public.blood_group_enum[]
    WHEN 'AB+' THEN ARRAY['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']::public.blood_group_enum[]
    WHEN 'AB-' THEN ARRAY['A-', 'B-', 'AB-', 'O-']::public.blood_group_enum[]
    WHEN 'O+'  THEN ARRAY['O+', 'O-']::public.blood_group_enum[]
    WHEN 'O-'  THEN ARRAY['O-']::public.blood_group_enum[]
  END;
$$;

-- 2. Eligible matching donors for a blood request (service_role only)
CREATE OR REPLACE FUNCTION public.get_eligible_donors(
  p_organization_id uuid,
  p_blood_group public.blood_group_enum
)
RETURNS TABLE (
  donor_id uuid,
  full_name text,
  blood_group public.blood_group_enum,
  campus_name text,
  phone text,
  notifications_enabled boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_eligibility_days integer := 90;
BEGIN
  SELECT COALESCE(o.eligibility_days, 90)
    INTO v_eligibility_days
    FROM public.organizations o
   WHERE o.id = p_organization_id;

  RETURN QUERY
  SELECT
    d.id AS donor_id,
    d.full_name,
    d.blood_group,
    d.campus_name,
    d.phone,
    d.notifications_enabled
  FROM public.donors d
  WHERE d.organization_id = p_organization_id
    AND d.is_active = true
    AND d.is_available = true
    AND d.blood_group = ANY(public.compatible_donor_blood_groups(p_blood_group))
    AND (
      d.last_donation_date IS NULL
      OR d.last_donation_date <= (CURRENT_DATE - make_interval(days => v_eligibility_days))
    );
END;
$$;

-- 3. Trigger: Prevent duplicate active request for same blood group + hospital within window
CREATE OR REPLACE FUNCTION public.prevent_duplicate_active_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_window_minutes integer := 60;
  v_exists boolean;
BEGIN
  IF NEW.status <> 'active' THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(o.duplicate_request_window_minutes, 60)
    INTO v_window_minutes
    FROM public.organizations o
   WHERE o.id = NEW.organization_id;

  SELECT EXISTS (
    SELECT 1
      FROM public.blood_requests br
     WHERE br.organization_id = NEW.organization_id
       AND br.blood_group = NEW.blood_group
       AND lower(trim(br.hospital_name)) = lower(trim(NEW.hospital_name))
       AND br.status = 'active'
       AND br.created_at >= (now() - make_interval(mins => v_window_minutes))
  ) INTO v_exists;

  IF v_exists THEN
    RAISE EXCEPTION 'An active request for % at % already exists within the last % minutes.',
      NEW.blood_group, NEW.hospital_name, v_window_minutes
      USING ERRCODE = 'unique_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_prevent_duplicate_active_request
  BEFORE INSERT ON public.blood_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_duplicate_active_request();

-- 4. Trigger: Auto-fulfill blood request when units_fulfilled >= units_needed + updated_at
CREATE OR REPLACE FUNCTION public.handle_blood_request_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();

  IF NEW.status = 'active' AND NEW.units_fulfilled >= NEW.units_needed THEN
    NEW.status := 'fulfilled';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_handle_blood_request_update
  BEFORE UPDATE ON public.blood_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_blood_request_update();

-- 5. Trigger: Audit every create, edit, close, fulfill, and expire on blood_requests
CREATE OR REPLACE FUNCTION public.audit_blood_request_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_action text;
  v_actor uuid;
BEGIN
  v_actor := auth.uid();

  IF TG_OP = 'INSERT' THEN
    v_action := 'create_request';
    INSERT INTO public.audit_log (actor_id, action, entity, entity_id, details)
    VALUES (
      COALESCE(v_actor, NEW.created_by),
      v_action,
      'blood_requests',
      NEW.id,
      jsonb_build_object(
        'blood_group', NEW.blood_group,
        'units_needed', NEW.units_needed,
        'hospital_name', NEW.hospital_name,
        'urgency', NEW.urgency,
        'status', NEW.status
      )
    );
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.status IS DISTINCT FROM NEW.status THEN
      IF NEW.status = 'closed' THEN
        v_action := 'close_request';
      ELSIF NEW.status = 'fulfilled' THEN
        v_action := 'fulfill_request';
      ELSIF NEW.status = 'expired' THEN
        v_action := 'expire_request';
      ELSE
        v_action := 'update_request';
      END IF;
    ELSE
      v_action := 'update_request';
    END IF;

    INSERT INTO public.audit_log (actor_id, action, entity, entity_id, details)
    VALUES (
      v_actor,
      v_action,
      'blood_requests',
      NEW.id,
      jsonb_build_object(
        'old_status', OLD.status,
        'new_status', NEW.status,
        'old_units_fulfilled', OLD.units_fulfilled,
        'new_units_fulfilled', NEW.units_fulfilled,
        'units_needed', NEW.units_needed
      )
    );
    RETURN NEW;
  END IF;

  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_audit_blood_request_changes
  AFTER INSERT OR UPDATE ON public.blood_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_blood_request_changes();

-- 6. Trigger: Audit donor edit, deactivate/reactivate, edit_key reset, and delete
CREATE OR REPLACE FUNCTION public.audit_donor_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_action text;
  v_actor uuid := auth.uid();
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.edit_key_hash IS DISTINCT FROM NEW.edit_key_hash THEN
      -- admin_reset_donor_edit_key writes its own audit entry with p_admin_id
      IF v_actor IS NULL THEN
        RETURN NEW;
      END IF;
      v_action := 'reset_donor_edit_key';
    ELSIF OLD.is_active = true AND NEW.is_active = false THEN
      v_action := 'deactivate_donor';
    ELSIF OLD.is_active = false AND NEW.is_active = true THEN
      v_action := 'reactivate_donor';
    ELSE
      v_action := 'edit_donor';
    END IF;

    INSERT INTO public.audit_log (actor_id, action, entity, entity_id, details)
    VALUES (
      v_actor,
      v_action,
      'donors',
      NEW.id,
      jsonb_build_object(
        'old_is_active', OLD.is_active,
        'new_is_active', NEW.is_active,
        'old_is_available', OLD.is_available,
        'new_is_available', NEW.is_available,
        'old_last_donation_date', OLD.last_donation_date,
        'new_last_donation_date', NEW.last_donation_date
      )
    );
    RETURN NEW;

  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO public.audit_log (actor_id, action, entity, entity_id, details)
    VALUES (
      v_actor,
      'delete_donor',
      'donors',
      OLD.id,
      jsonb_build_object(
        'blood_group', OLD.blood_group,
        'campus_name', OLD.campus_name
      )
    );
    RETURN OLD;
  END IF;

  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_audit_donor_changes
  AFTER UPDATE OR DELETE ON public.donors
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_donor_changes();

-- 7. Auto-expire overdue blood requests (invoked by pg_cron)
CREATE OR REPLACE FUNCTION public.expire_overdue_blood_requests()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE public.blood_requests
     SET status = 'expired'
   WHERE status = 'active'
     AND expires_at <= now();

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- 8. Database-backed registration rate limiter (service_role only)
CREATE OR REPLACE FUNCTION public.check_registration_rate_limit(
  p_ip_hash text,
  p_max_requests integer DEFAULT 30,
  p_window_minutes integer DEFAULT 15
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_recent_count integer;
BEGIN
  -- Clean up old entries outside a 24-hour window to keep table small
  DELETE FROM public.registration_rate_limits
   WHERE created_at < (now() - interval '24 hours');

  SELECT count(*)
    INTO v_recent_count
    FROM public.registration_rate_limits
   WHERE ip_hash = p_ip_hash
     AND created_at >= (now() - make_interval(mins => p_window_minutes));

  IF v_recent_count >= p_max_requests THEN
    RETURN false;
  END IF;

  INSERT INTO public.registration_rate_limits (ip_hash)
  VALUES (p_ip_hash);

  RETURN true;
END;
$$;

-- 9. Public donor registration RPC (called ONLY via server-side API with service_role)
CREATE OR REPLACE FUNCTION public.register_donor(
  p_organization_id uuid,
  p_full_name text,
  p_campus_name text,
  p_blood_group public.blood_group_enum,
  p_class text,
  p_division text,
  p_year text,
  p_semester text,
  p_phone text,
  p_last_donation_date date,
  p_is_available boolean,
  p_edit_key_hash text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_donor_id uuid;
BEGIN
  INSERT INTO public.donors (
    organization_id,
    full_name,
    campus_name,
    blood_group,
    class,
    division,
    year,
    semester,
    phone,
    last_donation_date,
    is_available,
    edit_key_hash,
    consent_given_at,
    eligibility_confirmed_at
  )
  VALUES (
    p_organization_id,
    trim(p_full_name),
    trim(p_campus_name),
    p_blood_group,
    p_class,
    p_division,
    p_year,
    p_semester,
    p_phone,
    p_last_donation_date,
    COALESCE(p_is_available, true),
    p_edit_key_hash,
    now(),
    now()
  )
  RETURNING id INTO v_donor_id;

  RETURN v_donor_id;
END;
$$;

-- 10. Device-authenticated RPC: donor self-update (availability & last donation date)
CREATE OR REPLACE FUNCTION public.update_donor_self(
  p_donor_id uuid,
  p_edit_key_hash text,
  p_is_available boolean,
  p_last_donation_date date
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_updated integer;
BEGIN
  UPDATE public.donors
     SET is_available = p_is_available,
         last_donation_date = p_last_donation_date
   WHERE id = p_donor_id
     AND edit_key_hash = p_edit_key_hash
     AND is_active = true;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated = 1;
END;
$$;

-- 11. Device-authenticated RPC: donor opt-out ("Stop notifications")
CREATE OR REPLACE FUNCTION public.disable_donor_notifications(
  p_donor_id uuid,
  p_edit_key_hash text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_updated integer;
BEGIN
  UPDATE public.donors
     SET notifications_enabled = false
   WHERE id = p_donor_id
     AND edit_key_hash = p_edit_key_hash
     AND is_active = true;

  GET DIAGNOSTICS v_updated = ROW_COUNT;

  IF v_updated = 1 THEN
    DELETE FROM public.device_tokens
     WHERE donor_id = p_donor_id;
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

-- 12. Device-authenticated RPC: register FCM device token
CREATE OR REPLACE FUNCTION public.register_device_token(
  p_donor_id uuid,
  p_edit_key_hash text,
  p_token text,
  p_platform text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_valid boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.donors
     WHERE id = p_donor_id
       AND edit_key_hash = p_edit_key_hash
       AND is_active = true
  ) INTO v_valid;

  IF NOT v_valid THEN
    RETURN false;
  END IF;

  INSERT INTO public.device_tokens (donor_id, token, platform, last_seen_at)
  VALUES (p_donor_id, trim(p_token), trim(p_platform), now())
  ON CONFLICT (token)
  DO UPDATE SET
    donor_id = EXCLUDED.donor_id,
    platform = EXCLUDED.platform,
    last_seen_at = now();

  UPDATE public.donors
     SET notifications_enabled = true
   WHERE id = p_donor_id;

  RETURN true;
END;
$$;

-- 13. Device-authenticated RPC: mark a blood request as seen by donor
CREATE OR REPLACE FUNCTION public.mark_seen(
  p_donor_id uuid,
  p_edit_key_hash text,
  p_request_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_valid boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.donors
     WHERE id = p_donor_id
       AND edit_key_hash = p_edit_key_hash
       AND is_active = true
  ) INTO v_valid;

  IF NOT v_valid THEN
    RETURN false;
  END IF;

  INSERT INTO public.request_responses (request_id, donor_id, status, responded_at)
  VALUES (p_request_id, p_donor_id, 'seen', now())
  ON CONFLICT (request_id, donor_id)
  DO UPDATE SET
    status = CASE
      WHEN public.request_responses.status = 'notified' THEN 'seen'::public.response_status_enum
      ELSE public.request_responses.status
    END,
    responded_at = COALESCE(public.request_responses.responded_at, now());

  RETURN true;
END;
$$;

-- 14. Device-authenticated RPC: donor responds to a blood request
CREATE OR REPLACE FUNCTION public.respond_to_request(
  p_donor_id uuid,
  p_edit_key_hash text,
  p_request_id uuid,
  p_status public.response_status_enum
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_valid boolean;
BEGIN
  IF p_status NOT IN ('can_donate', 'cannot_donate') THEN
    RAISE EXCEPTION 'Invalid response status: %', p_status;
  END IF;

  SELECT EXISTS (
    SELECT 1
      FROM public.donors
     WHERE id = p_donor_id
       AND edit_key_hash = p_edit_key_hash
       AND is_active = true
  ) INTO v_valid;

  IF NOT v_valid THEN
    RETURN false;
  END IF;

  INSERT INTO public.request_responses (request_id, donor_id, status, responded_at)
  VALUES (p_request_id, p_donor_id, p_status, now())
  ON CONFLICT (request_id, donor_id)
  DO UPDATE SET
    status = EXCLUDED.status,
    responded_at = now();

  RETURN true;
END;
$$;

-- 15. Admin RPC: reset a donor's edit_key_hash (called via authenticated admin API using service_role)
CREATE OR REPLACE FUNCTION public.admin_reset_donor_edit_key(
  p_admin_id uuid,
  p_donor_id uuid,
  p_new_edit_key_hash text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_admin_org_id uuid;
  v_updated integer;
BEGIN
  SELECT p.organization_id
    INTO v_admin_org_id
    FROM public.profiles p
   WHERE p.id = p_admin_id
     AND p.role = 'admin';

  IF v_admin_org_id IS NULL THEN
    RETURN false;
  END IF;

  UPDATE public.donors
     SET edit_key_hash = p_new_edit_key_hash
   WHERE id = p_donor_id
     AND organization_id = v_admin_org_id;

  GET DIAGNOSTICS v_updated = ROW_COUNT;

  IF v_updated = 1 THEN
    INSERT INTO public.audit_log (actor_id, action, entity, entity_id, details)
    VALUES (
      p_admin_id,
      'admin_reset_edit_key',
      'donors',
      p_donor_id,
      jsonb_build_object('reason', 'admin_initiated')
    );
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

-- ============================================================================
-- STRICT EXECUTE PERMISSIONS
-- Revoke EXECUTE from PUBLIC, anon, and authenticated on all operational RPCs.
-- Grant EXECUTE ONLY to service_role.
-- ============================================================================

REVOKE EXECUTE ON FUNCTION public.get_eligible_donors(uuid, public.blood_group_enum) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.get_eligible_donors(uuid, public.blood_group_enum) TO service_role;

REVOKE EXECUTE ON FUNCTION public.expire_overdue_blood_requests() FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.expire_overdue_blood_requests() TO service_role;

REVOKE EXECUTE ON FUNCTION public.check_registration_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.check_registration_rate_limit(text, integer, integer) TO service_role;

REVOKE EXECUTE ON FUNCTION public.register_donor(uuid, text, text, public.blood_group_enum, text, text, text, text, text, date, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.register_donor(uuid, text, text, public.blood_group_enum, text, text, text, text, text, date, boolean, text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.update_donor_self(uuid, text, boolean, date) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.update_donor_self(uuid, text, boolean, date) TO service_role;

REVOKE EXECUTE ON FUNCTION public.disable_donor_notifications(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.disable_donor_notifications(uuid, text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.register_device_token(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.register_device_token(uuid, text, text, text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.mark_seen(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.mark_seen(uuid, text, uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION public.respond_to_request(uuid, text, uuid, public.response_status_enum) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.respond_to_request(uuid, text, uuid, public.response_status_enum) TO service_role;

REVOKE EXECUTE ON FUNCTION public.admin_reset_donor_edit_key(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.admin_reset_donor_edit_key(uuid, uuid, text) TO service_role;
