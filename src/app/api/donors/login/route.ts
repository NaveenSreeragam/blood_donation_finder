import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServiceClient } from '@/lib/supabase/admin';
import {
  generateEditKey,
  hashEditKey,
  hashIpAddress,
} from '@/lib/donor-registration/edit-key';
import { verifyDonorPassword } from '@/lib/donor-registration/password';
import { verifyTurnstileToken } from '@/lib/donor-registration/turnstile';
import { normalizeIndianPhone } from '@/lib/donor-registration/validation';

const INDIAN_MOBILE_REGEX = /^[6-9][0-9]{9}$/;
const LOGIN_MAX_ATTEMPTS = 10;
const LOGIN_WINDOW_MINUTES = 15;

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return request.headers.get('x-real-ip') || 'unknown';
}

/**
 * POST /api/donors/login
 * Authenticates a donor using mobile number + password (no OTP).
 * Protected by database-backed rate limiting and Cloudflare Turnstile.
 */
export async function POST(request: NextRequest) {
  let body: {
    phone?: string;
    password?: string;
    turnstileToken?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body.' },
      { status: 400 }
    );
  }

  const normalizedPhone = normalizeIndianPhone(body.phone || '');
  const password = body.password || '';

  if (!INDIAN_MOBILE_REGEX.test(normalizedPhone)) {
    return NextResponse.json(
      { error: 'Enter a valid 10-digit Indian mobile number.' },
      { status: 400 }
    );
  }

  if (!password) {
    return NextResponse.json(
      { error: 'Enter your password.' },
      { status: 400 }
    );
  }

  const clientIp = getClientIp(request);
  const supabase = createSupabaseServiceClient();

  // 1. Database-backed rate limit per IP + phone
  const rateKey = hashIpAddress(`donor_login:${clientIp}:${normalizedPhone}`);
  const { data: allowed, error: rateError } = await supabase.rpc(
    'check_registration_rate_limit',
    {
      p_ip_hash: rateKey,
      p_max_requests: LOGIN_MAX_ATTEMPTS,
      p_window_minutes: LOGIN_WINDOW_MINUTES,
    }
  );

  if (rateError) {
    console.error('Donor login rate limit error:', rateError.message);
    return NextResponse.json(
      { error: 'Could not verify login attempt. Please try again.' },
      { status: 500 }
    );
  }

  if (!allowed) {
    return NextResponse.json(
      {
        error:
          'Rate limit reached. Too many login attempts — please wait 15 minutes and try again.',
      },
      { status: 429 }
    );
  }

  // 2. Cloudflare Turnstile verification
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

  // 3. Look up donor by phone via service_role
  const { data: donor, error: donorError } = await supabase
    .from('donors')
    .select(
      'id, full_name, blood_group, campus_name, is_available, last_donation_date, notifications_enabled, is_active, password_hash'
    )
    .eq('phone', normalizedPhone)
    .single();

  if (donorError || !donor) {
    return NextResponse.json(
      { error: 'No donor account found with this mobile number.' },
      { status: 401 }
    );
  }

  if (!donor.is_active) {
    return NextResponse.json(
      {
        error:
          'This donor account is currently deactivated. Contact your NSS coordinator.',
      },
      { status: 403 }
    );
  }

  // 4. Verify password
  if (!verifyDonorPassword(password, donor.password_hash)) {
    return NextResponse.json(
      { error: 'Wrong password. Please try again.' },
      { status: 401 }
    );
  }

  // 5. Issue a fresh device edit_key and store its hash
  const rawEditKey = generateEditKey();
  const editKeyHash = hashEditKey(rawEditKey);

  const { error: updateErr } = await supabase
    .from('donors')
    .update({ edit_key_hash: editKeyHash })
    .eq('id', donor.id);

  if (updateErr) {
    console.error('Donor login key update error:', updateErr.message);
    return NextResponse.json(
      { error: 'Could not start session. Please try again.' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    donorId: donor.id,
    editKey: rawEditKey,
    donor: {
      fullName: donor.full_name,
      bloodGroup: donor.blood_group,
      campusName: donor.campus_name,
      isAvailable: Boolean(donor.is_available),
      lastDonationDate: donor.last_donation_date || null,
      pushEnabled: Boolean(donor.notifications_enabled),
    },
  });
}
