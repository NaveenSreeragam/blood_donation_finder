import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const DEFAULT_ORG_ID = '00000000-0000-0000-0000-000000000001';

/**
 * GET /api/organizations
 * Public read-only list of colleges/organizations (no PII; RLS allows public SELECT).
 */
export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('organizations')
    .select('id, name, location, category')
    .order('name', { ascending: true });

  if (error) {
    console.error('Load organizations error:', error.message);
    return NextResponse.json(
      { error: 'Could not load campus list.' },
      { status: 500 }
    );
  }

  const rows = data || [];
  // If real colleges have been seeded via 0005_kerala_colleges.sql, hide the placeholder default row
  const realColleges = rows.filter((r) => r.id !== DEFAULT_ORG_ID);
  const list = realColleges.length > 0 ? realColleges : rows;

  return NextResponse.json({ organizations: list });
}
