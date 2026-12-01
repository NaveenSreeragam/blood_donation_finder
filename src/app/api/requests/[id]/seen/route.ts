import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServiceClient } from '@/lib/supabase/admin';
import { hashEditKey } from '@/lib/donor-registration/edit-key';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/requests/[id]/seen
 * Records that a registered donor opened the blood request page.
 * Verified via device-authenticated donorId + editKey using service_role RPC.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: requestId } = await context.params;
  if (!UUID_REGEX.test(requestId)) {
    return NextResponse.json({ error: 'Invalid request ID.' }, { status: 400 });
  }

  let body: { donorId?: string; editKey?: string };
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

  const supabase = createSupabaseServiceClient();
  const { data: ok, error } = await supabase.rpc('mark_seen', {
    p_donor_id: body.donorId,
    p_edit_key_hash: hashEditKey(body.editKey),
    p_request_id: requestId,
  });

  if (error) {
    console.error('mark_seen RPC error:', error.message);
    return NextResponse.json(
      { error: 'Could not record seen status.' },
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
