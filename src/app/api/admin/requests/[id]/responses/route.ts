import { NextResponse, type NextRequest } from 'next/server';
import { getAuthenticatedAdmin } from '@/lib/auth/require-admin';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/admin/requests/[id]/responses
 * Returns live donor response statuses for a blood requirement (admin only, RLS enforced).
 */
export async function GET(
  _request: NextRequest,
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

  const { data, error } = await supabase
    .from('request_responses')
    .select(
      'id, status, responded_at, donor_id, donors(full_name, blood_group, campus_name, class, division, phone, notifications_enabled, is_available, is_active)'
    )
    .eq('request_id', id)
    .order('responded_at', { ascending: false, nullsFirst: false });

  if (error) {
    console.error('Load request responses error:', error.message);
    return NextResponse.json(
      { error: 'Could not load donor responses.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ responses: data || [] });
}
