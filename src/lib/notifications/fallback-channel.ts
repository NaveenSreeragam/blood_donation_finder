/**
 * Extension point for secondary notification channels (Telegram Bot / SMS).
 *
 * When a blood requirement has been active for more than 10 minutes without a
 * response from a notified donor, they are flagged as "Needs follow-up" on the
 * coordinator screen (/admin/requests/[id]).
 *
 * To enable automated Telegram or SMS escalation later:
 * 1. Configure provider credentials in .env (e.g. TELEGRAM_BOT_TOKEN or MSG91_API_KEY).
 * 2. Implement the provider call inside sendFallbackAlert() below.
 * 3. Log attempts to public.notification_log with channel = 'telegram' or 'sms'.
 */

export interface FallbackAlertPayload {
  requestId: string;
  donorId: string;
  donorPhone: string;
  bloodGroup: string;
  hospitalName: string;
  location: string;
  requestUrl: string;
}

export async function sendFallbackAlert(
  _payload: FallbackAlertPayload
): Promise<{ sent: boolean; channel: 'none' | 'telegram' | 'sms'; reason?: string }> {
  // EXTENSION POINT: Plug in Telegram Bot API or Indian DLT SMS provider here.
  return {
    sent: false,
    channel: 'none',
    reason: 'Fallback channel not configured yet.',
  };
}
