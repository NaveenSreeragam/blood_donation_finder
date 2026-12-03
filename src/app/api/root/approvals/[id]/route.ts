import { NextResponse, type NextRequest } from 'next/server';
import { getAuthenticatedRoot } from '@/lib/auth/require-admin';
import { createSupabaseServiceClient } from '@/lib/supabase/admin';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * PATCH /api/root/approvals/[id]
 * Root-only endpoint to approve or reject a coordinator account request.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid user ID.' }, { status: 400 });
  }

  const { supabase, user, isRoot } = await getAuthenticatedRoot();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }
  if (!isRoot) {
    return NextResponse.json({ error: 'Root access required.' }, { status: 403 });
  }

  let body: { status?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body.' },
      { status: 400 }
    );
  }

  if (body.status !== 'approved' && body.status !== 'rejected') {
    return NextResponse.json(
      { error: 'Status must be approved or rejected.' },
      { status: 400 }
    );
  }

  // Uses authenticated root client (RLS enforces is_root() AND role = 'admin')
  const { data, error } = await supabase
    .from('profiles')
    .update({
      approval_status: body.status,
      approved_by: user.id,
      approved_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('role', 'admin')
    .select(
      'id, full_name, email, phone, role, approval_status, approved_at, organization_id'
    )
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: 'Could not update coordinator approval status.' },
      { status: 400 }
    );
  }

  const serviceClient = createSupabaseServiceClient();
  await serviceClient.from('audit_log').insert({
    actor_id: user.id,
    action:
      body.status === 'approved'
        ? 'approve_coordinator'
        : 'reject_coordinator',
    entity: 'profiles',
    entity_id: id,
    details: {
      coordinator_email: data.email,
      approval_status: body.status,
    },
  });

  return NextResponse.json({ profile: data });
}
