import { NextResponse, type NextRequest } from 'next/server';
import { getAuthenticatedAdmin } from '@/lib/auth/require-admin';
import { createSupabaseServiceClient } from '@/lib/supabase/admin';
import { sendFcmWebPush } from '@/lib/push/fcm-server';
import { formatUrgencyLabel } from '@/lib/requests/validation';
import type { BloodRequest } from '@/lib/types/database';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/admin/requests/[id]/resend
 * Authenticated coordinator (or Root) resends a blood requirement push alert
 * to a single available donor and logs the attempt in public.notification_log.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: requestId } = await context.params;
  if (!UUID_REGEX.test(requestId)) {
    return NextResponse.json({ error: 'Invalid request ID.' }, { status: 400 });
  }

  const { supabase, user, profile } = await getAuthenticatedAdmin();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }
  if (!profile) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }

  let body: { donorId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body.' },
      { status: 400 }
    );
  }

  if (!body.donorId || !UUID_REGEX.test(body.donorId)) {
    return NextResponse.json({ error: 'Invalid donor ID.' }, { status: 400 });
  }

  // 1. Fetch active blood request (RLS scopes to coordinator's org or allows Root)
  const { data: bloodReq, error: reqError } = await supabase
    .from('blood_requests')
    .select('*')
    .eq('id', requestId)
    .single();

  if (reqError || !bloodReq) {
    return NextResponse.json(
      { error: 'Blood requirement not found.' },
      { status: 404 }
    );
  }

  const typedReq = bloodReq as BloodRequest;
  if (typedReq.status !== 'active') {
    return NextResponse.json(
      { error: 'Cannot resend alerts for a closed, fulfilled, or expired requirement.' },
      { status: 400 }
    );
  }

  // 2. Fetch donor (RLS scopes to coordinator's org or allows Root)
  const { data: donor, error: donorError } = await supabase
    .from('donors')
    .select('id, full_name, is_active, is_available')
    .eq('id', body.donorId)
    .single();

  if (donorError || !donor) {
    return NextResponse.json({ error: 'Donor not found.' }, { status: 404 });
  }

  if (!donor.is_active || !donor.is_available) {
    return NextResponse.json(
      { error: 'This donor is currently unavailable or deactivated.' },
      { status: 400 }
    );
  }

  // 3. Fetch donor's registered push tokens
  const { data: tokens, error: tokenError } = await supabase
    .from('device_tokens')
    .select('id, token, platform')
    .eq('donor_id', donor.id);

  if (tokenError) {
    return NextResponse.json(
      { error: 'Could not read donor device tokens.' },
      { status: 500 }
    );
  }

  if (!tokens || tokens.length === 0) {
    return NextResponse.json(
      { error: `${donor.full_name} has not enabled push notifications on any device.` },
      { status: 400 }
    );
  }

  // 4. Send reminder push and log in notification_log
  const remaining = Math.max(1, typedReq.units_needed - typedReq.units_fulfilled);
  const urgencyText = formatUrgencyLabel(typedReq.urgency);
  const title =
    typedReq.urgency === 'critical'
      ? `Reminder (Critical): ${typedReq.blood_group} blood needed`
      : `Reminder: ${typedReq.blood_group} blood needed (${urgencyText})`;
  const messageBody = `${remaining} unit${remaining === 1 ? '' : 's'} still needed at ${typedReq.hospital_name}, ${typedReq.location}. Tap to respond.`;

  const serviceClient = createSupabaseServiceClient();
  let sent = 0;
  let failed = 0;
  const errors: string[] = [];

  for (const row of tokens) {
    const res = await sendFcmWebPush(row.token, {
      title,
      body: messageBody,
      url: `/requests/${typedReq.id}`,
      data: {
        type: 'blood_request_reminder',
        request_id: typedReq.id,
        blood_group: typedReq.blood_group,
        urgency: typedReq.urgency,
      },
    });

    if (res.ok) {
      sent += 1;
      await serviceClient.from('notification_log').insert({
        request_id: typedReq.id,
        donor_id: donor.id,
        channel: 'fcm',
        status: 'retried',
        error: null,
      });
    } else {
      failed += 1;
      const errMsg = res.error || 'Unknown FCM error';
      errors.push(`${row.platform}: ${errMsg}`);
      await serviceClient.from('notification_log').insert({
        request_id: typedReq.id,
        donor_id: donor.id,
        channel: 'fcm',
        status: 'failed',
        error: errMsg,
      });
      if (res.isInvalidToken) {
        await serviceClient.from('device_tokens').delete().eq('id', row.id);
      }
    }
  }

  if (sent === 0 && failed > 0) {
    return NextResponse.json(
      {
        sent,
        failed,
        error: `Resend failed: ${errors.join('; ')}`,
      },
      { status: 502 }
    );
  }

  return NextResponse.json({ sent, failed, errors });
}
