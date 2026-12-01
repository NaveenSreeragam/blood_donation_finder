-- ============================================================================
-- CampusBlood - seed.sql
-- Seeds a default NSS college organization.
-- Update the organization name, campuses, and eligibility_days for your college.
-- ============================================================================

INSERT INTO public.organizations (
  id,
  name,
  campuses,
  eligibility_days,
  duplicate_request_window_minutes
)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'NSS Unit - Default College',
  ARRAY['Main Campus', 'Engineering Block', 'Science Block']::text[],
  90,
  60
)
ON CONFLICT (id) DO NOTHING;
