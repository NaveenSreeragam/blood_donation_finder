import { createSupabaseServiceClient } from '@/lib/supabase/admin';
import { sendFcmWebPush } from '@/lib/push/fcm-server';
import { formatUrgencyLabel } from '@/lib/requests/validation';
import type { BloodRequest } from '@/lib/types/database';

export interface AlertDispatchSummary {
  eligibleDonors: number;
  donorsWithTokens: number;
  sent: number;
  failed: number;
}

interface EligibleDonorRow {
  donor_id: string;
  full_name: string;
  blood_group: string;
  campus_name: string;
  phone: string;
  notifications_enabled: boolean;
}

/**
 * Finds all eligible compatible donors for a newly created blood request,
 * records them as 'notified' in request_responses, sends FCM web push alerts
 * to their registered devices, and logs every send in notification_log.
 */
export async function dispatchAlertsForRequest(
  request: BloodRequest
): Promise<AlertDispatchSummary> {
  const supabase = createSupabaseServiceClient();

  // 1. Find compatible, active, available, date-eligible donors via service_role RPC
  const { data: eligibleData, error: eligibleError } = await supabase.rpc(
    'get_eligible_donors',
    {
      p_organization_id: request.organization_id,
      p_blood_group: request.blood_group,
    }
  );

  if (eligibleError) {
    console.error('get_eligible_donors RPC error:', eligibleError.message);
    return { eligibleDonors: 0, donorsWithTokens: 0, sent: 0, failed: 0 };
  }

  const eligibleDonors = (eligibleData || []) as EligibleDonorRow[];
  if (eligibleDonors.length === 0) {
    return { eligibleDonors: 0, donorsWithTokens: 0, sent: 0, failed: 0 };
  }

  const donorIds = eligibleDonors.map((d) => d.donor_id);

  // 2. Record all eligible donors as 'notified' in request_responses
  const responseRows = donorIds.map((donorId) => ({
    request_id: request.id,
    donor_id: donorId,
    status: 'notified' as const,
  }));

  const { error: upsertErr } = await supabase
    .from('request_responses')
    .upsert(responseRows, {
      onConflict: 'request_id,donor_id',
      ignoreDuplicates: true,
    });

  if (upsertErr) {
    console.error('request_responses upsert error:', upsertErr.message);
  }

  // 3. Fetch FCM device tokens for eligible donors
  const { data: tokens, error: tokenErr } = await supabase
    .from('device_tokens')
    .select('id, donor_id, token, platform')
    .in('donor_id', donorIds);

  if (tokenErr || !tokens || tokens.length === 0) {
    return {
      eligibleDonors: eligibleDonors.length,
      donorsWithTokens: 0,
      sent: 0,
      failed: 0,
    };
  }

  const donorsWithTokens = new Set(tokens.map((t) => t.donor_id)).size;
  const urgencyText = formatUrgencyLabel(request.urgency);
  const title =
    request.urgency === 'critical'
      ? `Critical: ${request.blood_group} blood needed`
      : `${request.blood_group} blood needed (${urgencyText})`;
  const body = `${request.units_needed} unit${request.units_needed === 1 ? '' : 's'} at ${request.hospital_name}, ${request.location}. Tap to respond.`;
  const url = `/requests/${request.id}`;

  let sent = 0;
  let failed = 0;

  // 4. Send web push in parallel batches of 15 so serverless route stays fast
  const BATCH_SIZE = 15;
  for (let i = 0; i < tokens.length; i += BATCH_SIZE) {
    const batch = tokens.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (row) => {
        const res = await sendFcmWebPush(row.token, {
          title,
          body,
          url,
          data: {
            type: 'blood_request',
            request_id: request.id,
            blood_group: request.blood_group,
            urgency: request.urgency,
          },
        });
        return { row, res };
      })
    );

    const logRows: Array<{
      request_id: string;
      donor_id: string;
      channel: string;
      status: 'sent' | 'failed';
      error: string | null;
    }> = [];
    const invalidTokenIds: string[] = [];

    for (const { row, res } of results) {
      if (res.ok) {
        sent += 1;
        logRows.push({
          request_id: request.id,
          donor_id: row.donor_id,
          channel: 'fcm',
          status: 'sent',
          error: null,
        });
      } else {
        failed += 1;
        logRows.push({
          request_id: request.id,
          donor_id: row.donor_id,
          channel: 'fcm',
          status: 'failed',
          error: res.error || 'Unknown FCM error',
        });
        if (res.isInvalidToken) {
          invalidTokenIds.push(row.id);
        }
      }
    }

    if (logRows.length > 0) {
      await supabase.from('notification_log').insert(logRows);
    }
    if (invalidTokenIds.length > 0) {
      await supabase.from('device_tokens').delete().in('id', invalidTokenIds);
    }
  }

  return {
    eligibleDonors: eligibleDonors.length,
    donorsWithTokens,
    sent,
    failed,
  };
}
