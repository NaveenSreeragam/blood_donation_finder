-- ============================================================================
-- CampusBlood / JEEVA-B - 0007_donor_password.sql
-- Adds salted scrypt password_hash column to public.donors for donor login
-- without OTP, and updates register_donor RPC to store it (service_role only).
-- ============================================================================

ALTER TABLE public.donors
  ADD COLUMN IF NOT EXISTS password_hash text NULL;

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
  p_edit_key_hash text,
  p_password_hash text DEFAULT NULL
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
    password_hash,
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
    p_password_hash,
    now(),
    now()
  )
  RETURNING id INTO v_donor_id;

  RETURN v_donor_id;
END;
$$;

-- Restrict new overload strictly to service_role
REVOKE EXECUTE ON FUNCTION public.register_donor(
  uuid, text, text, public.blood_group_enum, text, text, text, text, text, date, boolean, text, text
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.register_donor(
  uuid, text, text, public.blood_group_enum, text, text, text, text, text, date, boolean, text, text
) TO service_role;
