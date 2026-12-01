import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/**
 * GET /api/requests/active
 * Public read-only list of active blood requirements (RLS enforces status='active'
 * and blood_requests contains zero donor data).
 */
export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('blood_requests')
    .select(
      'id, blood_group, units_needed, units_fulfilled, hospital_name, location, urgency, expires_at, created_at'
    )
    .eq('status', 'active')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: 'Could not load active requirements.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ requests: data || [] });
}
