import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServiceClient } from '@/lib/supabase/admin';
import { hashEditKey } from '@/lib/donor-registration/edit-key';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/donors/device-token
 * Registers or refreshes an FCM web push token for a donor using their
 * device-authenticated donorId + editKey via the service_role-only RPC.
 */
export async function POST(request: NextRequest) {
  let body: {
    donorId?: string;
    editKey?: string;
    token?: string;
    platform?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body.' },
      { status: 400 }
    );
  }

  if (!body.donorId || !UUID_REGEX.test(body.donorId) || !body.editKey) {
    return NextResponse.json(
      { error: 'Missing device registration key.' },
      { status: 400 }
    );
  }

  const token = (body.token || '').trim();
  const platform = (body.platform || 'web').trim().slice(0, 40);

  if (token.length < 20) {
    return NextResponse.json(
      { error: 'Invalid push device token.' },
      { status: 400 }
    );
  }

  const supabase = createSupabaseServiceClient();
  const { data: ok, error } = await supabase.rpc('register_device_token', {
    p_donor_id: body.donorId,
    p_edit_key_hash: hashEditKey(body.editKey),
    p_token: token,
    p_platform: platform,
  });

  if (error) {
    console.error('register_device_token RPC error:', error.message);
    return NextResponse.json(
      { error: 'Could not save device token. Please try again.' },
      { status: 500 }
    );
  }

  if (!ok) {
    return NextResponse.json(
      { error: 'Invalid device key or inactive donor record.' },
      { status: 403 }
    );
  }

  return NextResponse.json({ ok: true });
}
