import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServiceClient } from '@/lib/supabase/admin';
import { hashEditKey } from '@/lib/donor-registration/edit-key';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * POST /api/donors/self
 * Device-authenticated read of the donor's own live status from Supabase
 * (verifies donorId + editKey hash; never returns phone or other donors).
 */
export async function POST(request: NextRequest) {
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
  const { data, error } = await supabase
    .from('donors')
    .select(
      'id, full_name, blood_group, campus_name, is_available, last_donation_date, notifications_enabled, is_active'
    )
    .eq('id', body.donorId)
    .eq('edit_key_hash', hashEditKey(body.editKey))
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: 'Device key is invalid or donor record not found.' },
      { status: 403 }
    );
  }

  return NextResponse.json({ donor: data });
}

/**
 * PATCH /api/donors/self
 * Allows a donor on the same device (presenting donorId + editKey) to update
 * availability and last donation date via service_role-only RPC.
 */
export async function PATCH(request: NextRequest) {
  let body: {
    donorId?: string;
    editKey?: string;
    isAvailable?: boolean;
    lastDonationDate?: string | null;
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

  let lastDonationDate: string | null = null;
  if (body.lastDonationDate && body.lastDonationDate.trim() !== '') {
    const trimmed = body.lastDonationDate.trim();
    if (!ISO_DATE_REGEX.test(trimmed)) {
      return NextResponse.json(
        { error: 'Enter a valid last donation date.' },
        { status: 400 }
      );
    }
    const parsed = new Date(`${trimmed}T00:00:00Z`);
    const today = new Date();
    today.setUTCHours(23, 59, 59, 999);
    if (Number.isNaN(parsed.getTime()) || parsed > today) {
      return NextResponse.json(
        { error: 'Last donation date cannot be in the future.' },
        { status: 400 }
      );
    }
    lastDonationDate = trimmed;
  }

  const supabase = createSupabaseServiceClient();
  const { data: updated, error } = await supabase.rpc('update_donor_self', {
    p_donor_id: body.donorId,
    p_edit_key_hash: hashEditKey(body.editKey),
    p_is_available: Boolean(body.isAvailable),
    p_last_donation_date: lastDonationDate,
  });

  if (error) {
    console.error('update_donor_self RPC error:', error.message);
    return NextResponse.json(
      { error: 'Could not update your status. Please try again.' },
      { status: 500 }
    );
  }

  if (!updated) {
    return NextResponse.json(
      {
        error:
          'Device key is invalid or your donor record is inactive. Contact the NSS coordinator if you need a key reset.',
      },
      { status: 403 }
    );
  }

  return NextResponse.json({ ok: true });
}

/**
 * DELETE /api/donors/self
 * Allows a donor on the same device to stop notifications.
 */
export async function DELETE(request: NextRequest) {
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
  const { data: disabled, error } = await supabase.rpc(
    'disable_donor_notifications',
    {
      p_donor_id: body.donorId,
      p_edit_key_hash: hashEditKey(body.editKey),
    }
  );

  if (error) {
    console.error('disable_donor_notifications RPC error:', error.message);
    return NextResponse.json(
      { error: 'Could not disable notifications. Please try again.' },
      { status: 500 }
    );
  }

  if (!disabled) {
    return NextResponse.json(
      { error: 'Device key is invalid or donor record is inactive.' },
      { status: 403 }
    );
  }

  return NextResponse.json({ ok: true });
}
