import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServiceClient } from '@/lib/supabase/admin';
import {
  generateEditKey,
  hashEditKey,
} from '@/lib/donor-registration/edit-key';
import { hashDonorPassword } from '@/lib/donor-registration/password';
import { checkRegistrationRateLimit } from '@/lib/donor-registration/rate-limit';
import { verifyTurnstileToken } from '@/lib/donor-registration/turnstile';
import {
  validateDonorRegistration,
  type DonorRegistrationInput,
} from '@/lib/donor-registration/validation';

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return request.headers.get('x-real-ip') || 'unknown';
}

export async function POST(request: NextRequest) {
  let body: DonorRegistrationInput;
  try {
    body = (await request.json()) as DonorRegistrationInput;
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body.' },
      { status: 400 }
    );
  }

  // 1. Honeypot spam check
  if (body.website && body.website.trim() !== '') {
    return NextResponse.json(
      { error: 'Registration could not be processed.' },
      { status: 400 }
    );
  }

  const clientIp = getClientIp(request);

  // 2. Database-backed per-IP rate limit (generous for shared campus Wi-Fi)
  const allowed = await checkRegistrationRateLimit(clientIp);
  if (!allowed) {
    return NextResponse.json(
      {
        error:
          'Too many registration attempts from this network. Please wait a few minutes and try again.',
      },
      { status: 429 }
    );
  }

  // 3. Cloudflare Turnstile verification
  const turnstileResult = await verifyTurnstileToken(
    body.turnstileToken,
    clientIp
  );
  if (!turnstileResult.ok) {
    return NextResponse.json(
      { error: turnstileResult.error || 'Verification failed.' },
      { status: 400 }
    );
  }

  // 4. Validate and normalise donor fields (isolated layer for future phone OTP)
  const validation = validateDonorRegistration(body);
  if (!validation.ok) {
    return NextResponse.json(
      {
        error: 'Please correct the highlighted fields.',
        fieldErrors: validation.errors,
      },
      { status: 400 }
    );
  }

  const data = validation.data;
  const supabase = createSupabaseServiceClient();

  // 5. Verify selected campus exists in public.organizations
  const { data: org, error: orgError } = await supabase
    .from('organizations')
    .select('id, name, location')
    .eq('id', data.organizationId)
    .single();

  if (orgError || !org) {
    return NextResponse.json(
      {
        error: 'Please select a valid campus name from the list.',
        fieldErrors: {
          campusName: 'Selected campus name was not found.',
        },
      },
      { status: 400 }
    );
  }

  const canonicalCampusName = org.location
    ? `${org.name} (${org.location})`
    : org.name;

  const rawEditKey = generateEditKey();
  const editKeyHash = hashEditKey(rawEditKey);
  const passwordHash = hashDonorPassword(data.password);

  // 6. Insert via service_role-only RPC
  const { data: donorId, error } = await supabase.rpc('register_donor', {
    p_organization_id: org.id,
    p_full_name: data.fullName,
    p_campus_name: canonicalCampusName,
    p_blood_group: data.bloodGroup,
    p_class: data.className,
    p_division: data.division,
    p_year: data.year,
    p_semester: data.semester,
    p_phone: data.phone,
    p_last_donation_date: data.lastDonationDate,
    p_is_available: data.isAvailable,
    p_edit_key_hash: editKeyHash,
    p_password_hash: passwordHash,
  });

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json(
        {
          error:
            'This phone number is already registered. No duplicate record was created.',
          fieldErrors: {
            phone: 'This phone number is already registered.',
          },
        },
        { status: 409 }
      );
    }

    console.error('register_donor RPC error:', {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });

    if (error.code === '23503') {
      return NextResponse.json(
        {
          error:
            'Organization record not found in database. Please run supabase/seed.sql first.',
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        error:
          process.env.NODE_ENV !== 'production'
            ? `Could not save registration: ${error.message}`
            : 'Could not save registration. Please try again.',
      },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      donorId,
      editKey: rawEditKey,
    },
    { status: 201 }
  );
}
