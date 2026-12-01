import { NextResponse, type NextRequest } from 'next/server';
import { getAuthenticatedAdmin } from '@/lib/auth/require-admin';
import { dispatchAlertsForRequest } from '@/lib/push/dispatch-request-alerts';
import {
  validateBloodRequest,
  type BloodRequestInput,
} from '@/lib/requests/validation';
import type { BloodRequest } from '@/lib/types/database';

/**
 * POST /api/admin/requests
 * Creates a new blood requirement for the authenticated admin's organization.
 * Duplicate active request prevention and audit logging are enforced by DB triggers.
 */
export async function POST(request: NextRequest) {
  const { supabase, user, profile } = await getAuthenticatedAdmin();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }
  if (!profile) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }

  let body: BloodRequestInput;
  try {
    body = (await request.json()) as BloodRequestInput;
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body.' },
      { status: 400 }
    );
  }

  const validation = validateBloodRequest(body, { isEdit: false });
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
    .insert({
      organization_id: profile.organization_id,
      blood_group: d.blood_group,
      units_needed: d.units_needed,
      units_fulfilled: 0,
      hospital_name: d.hospital_name,
      location: d.location,
      urgency: d.urgency,
      patient_note: d.patient_note,
      contact_name: d.contact_name,
      contact_phone: d.contact_phone,
      status: 'active',
      expires_at: d.expires_at,
      created_by: user.id,
    })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json(
        {
          error:
            error.message ||
            'An active request for this blood group and hospital already exists.',
        },
        { status: 409 }
      );
    }

    console.error('Create blood request error:', error.message);
    return NextResponse.json(
      { error: 'Could not create blood requirement. Please try again.' },
      { status: 500 }
    );
  }

  const alertSummary = await dispatchAlertsForRequest(data as BloodRequest);

  return NextResponse.json(
    { request: data, alertSummary },
    { status: 201 }
  );
}
