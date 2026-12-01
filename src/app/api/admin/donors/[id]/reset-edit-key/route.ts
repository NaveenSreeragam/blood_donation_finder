import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/admin';
import {
  generateEditKey,
  hashEditKey,
} from '@/lib/donor-registration/edit-key';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/admin/donors/[id]/reset-edit-key
 * Authenticated admin resets a donor's edit_key_hash and receives the new
 * one-time edit key to share with the donor if they lost device storage.
 */
export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid donor ID.' }, { status: 400 });
  }

  const authClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  // Verify caller is an admin in profiles
  const { data: profile } = await authClient
    .from('profiles')
    .select('id, role')
    .eq('id', user.id)
    .single();

  if (!profile || profile.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }

  const newEditKey = generateEditKey();
  const newEditKeyHash = hashEditKey(newEditKey);

  const serviceClient = createSupabaseServiceClient();
  const { data: ok, error } = await serviceClient.rpc(
    'admin_reset_donor_edit_key',
    {
      p_admin_id: user.id,
      p_donor_id: id,
      p_new_edit_key_hash: newEditKeyHash,
    }
  );

  if (error || !ok) {
    return NextResponse.json(
      { error: 'Could not reset edit key for this donor.' },
      { status: 400 }
    );
  }

  return NextResponse.json({
    donorId: id,
    editKey: newEditKey,
  });
}
