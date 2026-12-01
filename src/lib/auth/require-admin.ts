import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { AdminProfile } from '@/lib/types/database';

export async function getAuthenticatedAdmin() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { supabase, user: null, profile: null };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, organization_id, full_name, role, phone')
    .eq('id', user.id)
    .single();

  if (!profile || profile.role !== 'admin') {
    return { supabase, user, profile: null };
  }

  return {
    supabase,
    user,
    profile: profile as AdminProfile,
  };
}
