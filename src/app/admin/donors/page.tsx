import { redirect } from 'next/navigation';
import { COLLEGE_CONFIG } from '@/config/college';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { AdminDonorTable } from '@/components/AdminDonorTable';
import { AdminSignOutButton } from '@/components/AdminSignOutButton';
import type { Donor } from '@/lib/types/database';

export const dynamic = 'force-dynamic';

export default async function AdminDonorsPage() {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/admin/login');
  }

  // Verify the signed-in user is a registered admin in public.profiles
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, role, organization_id')
    .eq('id', user.id)
    .single();

  if (profileError || !profile || profile.role !== 'admin') {
    return (
      <div className="space-y-4 rounded-[4px] border border-gray-300 bg-white p-4">
        <h1 className="text-lg font-bold text-[#1F2937]">Access denied</h1>
        <p className="text-sm text-gray-700">
          Your account is not assigned as an NSS coordinator admin. Contact the
          system administrator to add your profile in the database.
        </p>
        <AdminSignOutButton />
      </div>
    );
  }

  const { data: org } = await supabase
    .from('organizations')
    .select('eligibility_days')
    .eq('id', profile.organization_id)
    .single();

  const { data: donors, error: donorsError } = await supabase
    .from('donors')
    .select(
      'id, organization_id, full_name, campus_name, blood_group, class, division, year, semester, phone, last_donation_date, is_available, consent_given_at, eligibility_confirmed_at, notifications_enabled, is_active, created_at'
    )
    .order('created_at', { ascending: false });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-300 pb-3">
        <div>
          <h1 className="text-xl font-bold text-[#1F2937]">Donor Registry</h1>
          <p className="text-sm text-gray-700">
            Signed in as {profile.full_name}
          </p>
        </div>
        <AdminSignOutButton />
      </div>

      {donorsError ? (
        <p
          role="alert"
          className="rounded-[4px] border border-[#B3261E] bg-white p-3 text-sm text-[#B3261E]"
        >
          Could not load donors: {donorsError.message}
        </p>
      ) : (
        <AdminDonorTable
          initialDonors={(donors || []) as Donor[]}
          eligibilityDays={
            org?.eligibility_days ?? COLLEGE_CONFIG.eligibilityDays
          }
        />
      )}
    </div>
  );
}
