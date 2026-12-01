import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/admin';
import { sendFcmWebPush } from '@/lib/push/fcm-server';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/admin/push/test
 * Authenticated NSS admin sends a single test push notification to a donor's
 * registered device token(s) and logs the outcome in public.notification_log.
 */
export async function POST(request: NextRequest) {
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

  // 1. Verify authenticated admin via RLS-enforced server client
  const authClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  const { data: profile } = await authClient
    .from('profiles')
    .select('id, role')
    .eq('id', user.id)
    .single();

  if (!profile || profile.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }

  // 2. Fetch donor + device tokens scoped to admin's organization via RLS
  const { data: donor, error: donorError } = await authClient
    .from('donors')
    .select('id, full_name, blood_group, is_active')
    .eq('id', body.donorId)
    .single();

  if (donorError || !donor) {
    return NextResponse.json({ error: 'Donor not found.' }, { status: 404 });
  }

  const { data: tokens, error: tokenError } = await authClient
    .from('device_tokens')
    .select('id, token, platform')
    .eq('donor_id', donor.id);

  if (tokenError) {
    return NextResponse.json(
      { error: 'Could not read device tokens.' },
      { status: 500 }
    );
  }

  if (!tokens || tokens.length === 0) {
    return NextResponse.json(
      {
        error:
          'This donor has not enabled push notifications on any device yet.',
      },
      { status: 400 }
    );
  }

  // 3. Send test push to each registered device and log results
  const serviceClient = createSupabaseServiceClient();
  let sent = 0;
  let failed = 0;
  const errors: string[] = [];

  for (const row of tokens) {
    const result = await sendFcmWebPush(row.token, {
      title: 'CampusBlood Test Alert',
      body: `Test push for ${donor.full_name} (${donor.blood_group}). Push alerts are working on this device.`,
      url: '/register',
      data: {
        type: 'test_push',
        donor_id: donor.id,
      },
    });

    if (result.ok) {
      sent += 1;
      await serviceClient.from('notification_log').insert({
        request_id: null,
        donor_id: donor.id,
        channel: 'fcm',
        status: 'sent',
        error: null,
      });
    } else {
      failed += 1;
      const errMsg = result.error || 'Unknown push error';
      errors.push(`${row.platform}: ${errMsg}`);

      await serviceClient.from('notification_log').insert({
        request_id: null,
        donor_id: donor.id,
        channel: 'fcm',
        status: 'failed',
        error: errMsg,
      });

      if (result.isInvalidToken) {
        await serviceClient.from('device_tokens').delete().eq('id', row.id);
      }
    }
  }

  if (sent === 0 && failed > 0) {
    return NextResponse.json(
      {
        sent,
        failed,
        error: `Test push failed: ${errors.join('; ')}`,
      },
      { status: 502 }
    );
  }

  return NextResponse.json({
    sent,
    failed,
    errors,
  });
}
