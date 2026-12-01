import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getAuthenticatedAdmin } from '@/lib/auth/require-admin';
import { AdminNav } from '@/components/AdminNav';
import { AdminSignOutButton } from '@/components/AdminSignOutButton';
import { BloodRequestForm } from '@/components/BloodRequestForm';
import type { BloodRequest } from '@/lib/types/database';

export const dynamic = 'force-dynamic';

export default async function EditBloodRequestPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const { supabase, user, profile } = await getAuthenticatedAdmin();

  if (!user) {
    redirect('/admin/login');
  }
  if (!profile) {
    return (
      <div className="space-y-4 rounded-[4px] border border-gray-300 bg-white p-4">
        <h1 className="text-lg font-bold text-[#1F2937]">Access denied</h1>
        <p className="text-sm text-gray-700">
          Your account is not assigned as an NSS coordinator admin.
        </p>
        <AdminSignOutButton />
      </div>
    );
  }

  const { data: requestRow, error } = await supabase
    .from('blood_requests')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !requestRow) {
    return (
      <div className="space-y-4">
        <AdminNav coordinatorName={profile.full_name} />
        <div className="rounded-[4px] border border-gray-300 bg-white p-4 text-sm text-gray-700">
          <p className="font-bold text-[#1F2937]">Requirement not found</p>
          <p className="mt-1">
            This blood requirement does not exist or belongs to another
            organization.
          </p>
          <Link
            href="/admin/requests"
            className="mt-3 inline-block text-sm font-medium text-[#1F2937] underline"
          >
            Back to requirements
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <AdminNav coordinatorName={profile.full_name} />

      <div>
        <h1 className="text-xl font-bold text-[#1F2937]">
          Edit Blood Requirement
        </h1>
        <p className="mt-1 text-sm text-gray-700">
          Update fulfilled units, edit details, or close this requirement.
        </p>
      </div>

      <BloodRequestForm
        mode="edit"
        initialRequest={requestRow as BloodRequest}
      />
    </div>
  );
}
