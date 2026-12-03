import { redirect } from 'next/navigation';
import { getAuthenticatedAdmin } from '@/lib/auth/require-admin';
import { AdminNav } from '@/components/AdminNav';
import { AdminSignOutButton } from '@/components/AdminSignOutButton';
import { BloodRequestForm } from '@/components/BloodRequestForm';

export const dynamic = 'force-dynamic';

export default async function NewBloodRequestPage() {
  const { user, profile } = await getAuthenticatedAdmin();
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

  return (
    <div className="space-y-4">
      <AdminNav
        coordinatorName={profile.full_name}
        isRoot={profile.role === 'root'}
      />

      <div>
        <h1 className="text-xl font-bold text-[#1F2937]">
          Create Blood Requirement
        </h1>
        <p className="mt-1 text-sm text-gray-700">
          Enter the verified blood requirement details. Do not enter full
          patient names.
        </p>
      </div>

      <BloodRequestForm
        mode="create"
        defaultContactName={profile.full_name}
        defaultContactPhone={profile.phone}
      />
    </div>
  );
}
