import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServiceClient } from '@/lib/supabase/admin';
import { normalizeIndianPhone } from '@/lib/donor-registration/validation';
import { checkRegistrationRateLimit } from '@/lib/donor-registration/rate-limit';
import { verifyTurnstileToken } from '@/lib/donor-registration/turnstile';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INDIAN_MOBILE_REGEX = /^[6-9][0-9]{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return request.headers.get('x-real-ip') || 'unknown';
}

/**
 * POST /api/admin/signup
 * Creates a coordinator account in 'pending' status awaiting Root approval.
 * Root accounts can NEVER be created here.
 */
export async function POST(request: NextRequest) {
  let body: {
    fullName?: string;
    organizationId?: string;
    phone?: string;
    email?: string;
    password?: string;
    website?: string;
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

  if (body.website && body.website.trim() !== '') {
    return NextResponse.json(
      { error: 'Request could not be processed.' },
      { status: 400 }
    );
  }

  const clientIp = getClientIp(request);

  const allowed = await checkRegistrationRateLimit(clientIp);
  if (!allowed) {
    return NextResponse.json(
      {
        error:
          'Too many signup requests from this network. Please wait a few minutes and try again.',
      },
      { status: 429 }
    );
  }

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

  const fullName = (body.fullName || '').trim();
  const organizationId = (body.organizationId || '').trim();
  const phone = normalizeIndianPhone(body.phone || '');
  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || '';

  const fieldErrors: Record<string, string> = {};
  if (fullName.length < 2 || fullName.length > 120) {
    fieldErrors.fullName = 'Enter your full name (2 to 120 characters).';
  }
  if (!UUID_REGEX.test(organizationId)) {
    fieldErrors.campusName = 'Select your campus name from the list.';
  }
  if (!INDIAN_MOBILE_REGEX.test(phone)) {
    fieldErrors.phone =
      'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.';
  }
  if (!EMAIL_REGEX.test(email)) {
    fieldErrors.email = 'Enter a valid email address.';
  }
  if (password.length < 8) {
    fieldErrors.password = 'Password must be at least 8 characters long.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return NextResponse.json(
      { error: 'Please correct the highlighted fields.', fieldErrors },
      { status: 400 }
    );
  }

  const supabase = createSupabaseServiceClient();

  // Verify chosen college exists
  const { data: org, error: orgError } = await supabase
    .from('organizations')
    .select('id, name')
    .eq('id', organizationId)
    .single();

  if (orgError || !org) {
    return NextResponse.json(
      {
        error: 'Selected campus name was not found.',
        fieldErrors: { campusName: 'Select a valid campus name.' },
      },
      { status: 400 }
    );
  }

  // Create Auth user
  const { data: createdAuth, error: authError } =
    await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

  if (authError || !createdAuth?.user) {
    const msg = authError?.message || '';
    if (msg.toLowerCase().includes('already')) {
      return NextResponse.json(
        {
          error: 'An account with this email already exists.',
          fieldErrors: { email: 'This email is already registered.' },
        },
        { status: 409 }
      );
    }
    console.error('Coordinator signup auth error:', msg);
    return NextResponse.json(
      { error: 'Could not create coordinator account. Please try again.' },
      { status: 500 }
    );
  }

  // Insert profile as PENDING admin (never root, never auto-approved)
  const { error: profileError } = await supabase.from('profiles').insert({
    id: createdAuth.user.id,
    organization_id: org.id,
    full_name: fullName,
    role: 'admin',
    phone,
    email,
    approval_status: 'pending',
  });

  if (profileError) {
    // Clean up auth user if profile insert fails
    await supabase.auth.admin.deleteUser(createdAuth.user.id);
    console.error('Coordinator signup profile error:', profileError.message);
    return NextResponse.json(
      { error: 'Could not save coordinator profile. Please try again.' },
      { status: 500 }
    );
  }

  await supabase.from('audit_log').insert({
    actor_id: createdAuth.user.id,
    action: 'coordinator_signup_request',
    entity: 'profiles',
    entity_id: createdAuth.user.id,
    details: {
      organization_id: org.id,
      organization_name: org.name,
      email,
    },
  });

  return NextResponse.json({ ok: true }, { status: 201 });
}
