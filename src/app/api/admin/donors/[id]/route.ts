import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid donor ID.' }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  let body: {
    is_active?: boolean;
    is_available?: boolean;
    last_donation_date?: string | null;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body.' },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {};
  if (typeof body.is_active === 'boolean') {
    updates.is_active = body.is_active;
  }
  if (typeof body.is_available === 'boolean') {
    updates.is_available = body.is_available;
  }
  if (body.last_donation_date !== undefined) {
    updates.last_donation_date =
      body.last_donation_date === '' ? null : body.last_donation_date;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: 'No valid fields to update.' },
      { status: 400 }
    );
  }

  // Uses authenticated admin session so RLS + trg_audit_donor_changes apply
  const { data, error } = await supabase
    .from('donors')
    .update(updates)
    .eq('id', id)
    .select(
      'id, full_name, campus_name, blood_group, class, division, year, semester, phone, last_donation_date, is_available, is_active, notifications_enabled, created_at'
    )
    .single();

  if (error) {
    console.error('Admin donor update error:', error.message);
    return NextResponse.json(
      { error: 'Could not update donor record.' },
      { status: 400 }
    );
  }

  return NextResponse.json({ donor: data });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid donor ID.' }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  // Uses authenticated admin session so RLS + trg_audit_donor_changes apply
  const { error } = await supabase.from('donors').delete().eq('id', id);

  if (error) {
    console.error('Admin donor delete error:', error.message);
    return NextResponse.json(
      { error: 'Could not delete donor record.' },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true });
}
