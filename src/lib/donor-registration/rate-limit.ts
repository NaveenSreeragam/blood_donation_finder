import { createSupabaseServiceClient } from '@/lib/supabase/admin';
import { hashIpAddress } from '@/lib/donor-registration/edit-key';

const DEFAULT_MAX_REQUESTS = 30;
const DEFAULT_WINDOW_MINUTES = 15;

/**
 * Database-backed per-IP rate limiter for donor registration.
 * Defaults to a generous limit (30 / 15 min) because college Wi-Fi shares IPs.
 */
export async function checkRegistrationRateLimit(ip: string): Promise<boolean> {
  const maxRequests = Number(
    process.env.RATE_LIMIT_MAX_REQUESTS || DEFAULT_MAX_REQUESTS
  );
  const windowMinutes = Number(
    process.env.RATE_LIMIT_WINDOW_MINUTES || DEFAULT_WINDOW_MINUTES
  );

  const supabase = createSupabaseServiceClient();
  const { data, error } = await supabase.rpc('check_registration_rate_limit', {
    p_ip_hash: hashIpAddress(ip || 'unknown'),
    p_max_requests: maxRequests,
    p_window_minutes: windowMinutes,
  });

  if (error) {
    console.error('Rate limit check failed:', error.message);
    // Fail open only if DB rate limit function is unreachable, or fail closed?
    // Returning false prevents abuse if the DB is misconfigured.
    return false;
  }

  return Boolean(data);
}
