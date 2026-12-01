import { NextResponse, type NextRequest } from 'next/server';
import { getAuthenticatedAdmin } from '@/lib/auth/require-admin';
import {
  validateBloodRequest,
  type BloodRequestInput,
} from '@/lib/requests/validation';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * PATCH /api/admin/requests/[id]
 * Supports either:
 * - { action: 'close' } to close a requirement
 * - { action: 'units', unitsFulfilled: number } to quickly update units fulfilled
 * - full edit payload (validated via validateBloodRequest)
 * Auto-fulfill (when units_fulfilled >= units_needed) and audit_log are enforced by DB triggers.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid request ID.' }, { status: 400 });
  }

  const { supabase, user, profile } = await getAuthenticatedAdmin();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }
  if (!profile) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body.' },
      { status: 400 }
    );
  }

  if (body.action === 'close') {
    const { data, error } = await supabase
      .from('blood_requests')
      .update({ status: 'closed' })
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json(
        { error: 'Could not close requirement.' },
        { status: 400 }
      );
    }
    return NextResponse.json({ request: data });
  }

  if (body.action === 'units') {
    const unitsFulfilled = Number(body.unitsFulfilled);
    if (
      !Number.isInteger(unitsFulfilled) ||
      unitsFulfilled < 0 ||
      unitsFulfilled > 50
    ) {
      return NextResponse.json(
        { error: 'Enter a whole number of fulfilled units (0 or more).' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from('blood_requests')
      .update({ units_fulfilled: unitsFulfilled })
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json(
        { error: 'Could not update fulfilled units.' },
        { status: 400 }
      );
    }
    return NextResponse.json({ request: data });
  }

  const validation = validateBloodRequest(
    body as unknown as BloodRequestInput,
    { isEdit: true }
  );
  if (!validation.ok) {
    return NextResponse.json(
      {
        error: 'Please correct the highlighted fields.',
        fieldErrors: validation.errors,
      },
      { status: 400 }
    );
  }

  const d = validation.data;
  const { data, error } = await supabase
    .from('blood_requests')
    .update({
      blood_group: d.blood_group,
      units_needed: d.units_needed,
      units_fulfilled: d.units_fulfilled,
      hospital_name: d.hospital_name,
      location: d.location,
      urgency: d.urgency,
      patient_note: d.patient_note,
      contact_name: d.contact_name,
      contact_phone: d.contact_phone,
      expires_at: d.expires_at,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    console.error('Update blood request error:', error.message);
    return NextResponse.json(
      { error: 'Could not save changes. Please try again.' },
      { status: 400 }
    );
  }

  return NextResponse.json({ request: data });
}
