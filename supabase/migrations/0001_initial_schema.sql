-- ============================================================================
-- CampusBlood - 0001_initial_schema.sql
-- Core enums, tables, constraints, and indexes.
-- Note: class, division, year, and semester CHECK constraints mirror
-- src/config/college.ts. Update both if your college uses different values.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Enums
CREATE TYPE public.blood_group_enum AS ENUM (
  'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'
);

CREATE TYPE public.request_urgency_enum AS ENUM (
  'critical', 'within_24h', 'planned'
);

CREATE TYPE public.request_status_enum AS ENUM (
  'active', 'fulfilled', 'closed', 'expired'
);

CREATE TYPE public.response_status_enum AS ENUM (
  'notified', 'seen', 'can_donate', 'cannot_donate'
);

CREATE TYPE public.notification_status_enum AS ENUM (
  'queued', 'sent', 'failed', 'retried'
);

-- 2. Organizations (multi-college support + configurable settings)
CREATE TABLE public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  campuses text[] NOT NULL DEFAULT ARRAY['Main Campus']::text[],
  eligibility_days integer NOT NULL DEFAULT 90 CHECK (eligibility_days > 0),
  duplicate_request_window_minutes integer NOT NULL DEFAULT 60 CHECK (duplicate_request_window_minutes > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Donors (publicly registered via server-side API + RPC; no direct anon access)
CREATE TABLE public.donors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 2 AND 120),
  campus_name text NOT NULL CHECK (char_length(trim(campus_name)) BETWEEN 2 AND 120),
  blood_group public.blood_group_enum NOT NULL,
  class text NOT NULL CHECK (
    class IN (
      'B.Tech CS', 'B.Tech EC', 'B.Tech ME', 'B.Tech CE', 'B.Tech EEE',
      'B.Sc', 'B.Com', 'BA', 'MCA', 'M.Tech', 'Faculty / Staff'
    )
  ),
  division text NOT NULL CHECK (
    division IN ('A', 'B', 'C', 'D', 'N/A')
  ),
  year text NOT NULL CHECK (
    year IN ('1st Year', '2nd Year', '3rd Year', '4th Year', 'PG 1st Year', 'PG 2nd Year', 'Staff')
  ),
  semester text NOT NULL CHECK (
    semester IN ('S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'N/A')
  ),
  phone text NOT NULL UNIQUE CHECK (phone ~ '^[6-9][0-9]{9}$'),
  last_donation_date date NULL CHECK (last_donation_date IS NULL OR last_donation_date <= CURRENT_DATE),
  is_available boolean NOT NULL DEFAULT true,
  edit_key_hash text NOT NULL CHECK (char_length(edit_key_hash) = 64),
  consent_given_at timestamptz NOT NULL,
  eligibility_confirmed_at timestamptz NOT NULL,
  notifications_enabled boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_donors_org_blood_avail
  ON public.donors (organization_id, blood_group, is_available, is_active);

-- 4. Profiles (NSS coordinator admins only — created manually in DB)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  full_name text NOT NULL,
  role text NOT NULL DEFAULT 'admin' CHECK (role = 'admin'),
  phone text NOT NULL CHECK (phone ~ '^[6-9][0-9]{9}$')
);

CREATE INDEX idx_profiles_org ON public.profiles (organization_id);

-- 5. Blood Requests
CREATE TABLE public.blood_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  blood_group public.blood_group_enum NOT NULL,
  units_needed integer NOT NULL CHECK (units_needed > 0 AND units_needed <= 50),
  units_fulfilled integer NOT NULL DEFAULT 0 CHECK (units_fulfilled >= 0),
  hospital_name text NOT NULL CHECK (char_length(trim(hospital_name)) BETWEEN 2 AND 150),
  location text NOT NULL CHECK (char_length(trim(location)) BETWEEN 2 AND 150),
  urgency public.request_urgency_enum NOT NULL,
  patient_note text NULL CHECK (patient_note IS NULL OR char_length(patient_note) <= 300),
  contact_name text NOT NULL CHECK (char_length(trim(contact_name)) BETWEEN 2 AND 120),
  contact_phone text NOT NULL CHECK (contact_phone ~ '^[6-9][0-9]{9}$'),
  status public.request_status_enum NOT NULL DEFAULT 'active',
  expires_at timestamptz NOT NULL,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_blood_requests_org_status
  ON public.blood_requests (organization_id, status, expires_at);

-- 6. Request Responses
CREATE TABLE public.request_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.blood_requests(id) ON DELETE CASCADE,
  donor_id uuid NOT NULL REFERENCES public.donors(id) ON DELETE CASCADE,
  status public.response_status_enum NOT NULL DEFAULT 'notified',
  responded_at timestamptz NULL,
  UNIQUE (request_id, donor_id)
);

CREATE INDEX idx_request_responses_request ON public.request_responses (request_id, status);

-- 7. Device Tokens (FCM web push tokens)
CREATE TABLE public.device_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id uuid NOT NULL REFERENCES public.donors(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  platform text NOT NULL CHECK (char_length(trim(platform)) BETWEEN 2 AND 40),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_device_tokens_donor ON public.device_tokens (donor_id);

-- 8. Notification Log
CREATE TABLE public.notification_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NULL REFERENCES public.blood_requests(id) ON DELETE SET NULL,
  donor_id uuid NOT NULL REFERENCES public.donors(id) ON DELETE CASCADE,
  channel text NOT NULL DEFAULT 'fcm',
  status public.notification_status_enum NOT NULL DEFAULT 'queued',
  error text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_notification_log_request ON public.notification_log (request_id, status);

-- 9. Audit Log
CREATE TABLE public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id uuid NOT NULL,
  details jsonb NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_log_entity ON public.audit_log (entity, entity_id, created_at DESC);

-- 10. Database-backed Registration Rate Limits (accessed only by service_role RPC)
CREATE TABLE public.registration_rate_limits (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ip_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_registration_rate_limits_ip_time
  ON public.registration_rate_limits (ip_hash, created_at DESC);
