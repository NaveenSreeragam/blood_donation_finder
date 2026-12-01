import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServiceClient } from '@/lib/supabase/admin';
import { hashEditKey } from '@/lib/donor-registration/edit-key';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/requests/[id]/respond
 * Records a donor's response ('can_donate' or 'cannot_donate') via the
 * device-authenticated service_role RPC respond_to_request.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: requestId } = await context.params;
  if (!UUID_REGEX.test(requestId)) {
    return NextResponse.json({ error: 'Invalid request ID.' }, { status: 400 });
  }

  let body: { donorId?: string; editKey?: string; status?: string };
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

  if (body.status !== 'can_donate' && body.status !== 'cannot_donate') {
    return NextResponse.json(
      { error: 'Invalid response option.' },
      { status: 400 }
    );
  }

  const supabase = createSupabaseServiceClient();
  const { data: ok, error } = await supabase.rpc('respond_to_request', {
    p_donor_id: body.donorId,
    p_edit_key_hash: hashEditKey(body.editKey),
    p_request_id: requestId,
    p_status: body.status,
  });

  if (error) {
    console.error('respond_to_request RPC error:', error.message);
    return NextResponse.json(
      { error: 'Could not save your response. Please try again.' },
      { status: 500 }
    );
  }

  if (!ok) {
    return NextResponse.json(
      { error: 'Invalid device key or inactive donor record.' },
      { status: 403 }
    );
  }

  return NextResponse.json({ ok: true, status: body.status });
}
