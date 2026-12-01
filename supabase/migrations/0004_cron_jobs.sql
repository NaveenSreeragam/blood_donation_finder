-- ============================================================================
-- CampusBlood - 0004_cron_jobs.sql
-- Auto-expire overdue blood requests using pg_cron.
-- Note: On Supabase hosted projects, enable pg_cron in Dashboard -> Extensions
-- if it is not already enabled.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('campusblood-expire-requests')
    WHERE EXISTS (
      SELECT 1 FROM cron.job WHERE jobname = 'campusblood-expire-requests'
    );

    PERFORM cron.schedule(
      'campusblood-expire-requests',
      '*/5 * * * *',
      'SELECT public.expire_overdue_blood_requests();'
    );
  END IF;
END;
$do$;
