import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { AdminProfile } from '@/lib/types/database';

export async function getAuthenticatedAdmin() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { supabase, user: null, profile: null, rawProfile: null };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select(
      'id, organization_id, full_name, role, phone, email, approval_status, approved_by, approved_at, created_at'
    )
    .eq('id', user.id)
    .single();

  if (!profile) {
    return { supabase, user, profile: null, rawProfile: null };
  }

  const typed = profile as AdminProfile;
  const isApproved =
    (typed.role === 'admin' || typed.role === 'root') &&
    typed.approval_status === 'approved';

  return {
    supabase,
    user,
    profile: isApproved ? typed : null,
    rawProfile: typed,
  };
}

export async function getAuthenticatedRoot() {
  const result = await getAuthenticatedAdmin();
  if (!result.profile || result.profile.role !== 'root') {
    return { ...result, isRoot: false, profile: null };
  }
  return { ...result, isRoot: true, profile: result.profile };
}
