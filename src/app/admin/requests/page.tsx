import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getAuthenticatedAdmin } from '@/lib/auth/require-admin';
import { AdminNav } from '@/components/AdminNav';
import { AdminRequestList } from '@/components/AdminRequestList';
import { AdminSignOutButton } from '@/components/AdminSignOutButton';
import type { BloodRequest } from '@/lib/types/database';

export const dynamic = 'force-dynamic';

export default async function AdminRequestsPage() {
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

  const { data: requests, error } = await supabase
    .from('blood_requests')
    .select('*')
    .order('created_at', { ascending: false });

  return (
    <div className="space-y-4">
      <AdminNav
        coordinatorName={profile.full_name}
        isRoot={profile.role === 'root'}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-[#1F2937]">Blood Requirements</h1>
        <Link
          href="/admin/requests/new"
          className="inline-flex min-h-[44px] items-center rounded-[4px] bg-[#B3261E] px-4 py-2 text-sm font-medium text-white no-underline hover:bg-[#8F1D17]"
        >
          Create requirement
        </Link>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-[4px] border border-[#B3261E] bg-white p-3 text-sm text-[#B3261E]"
        >
          Could not load requirements: {error.message}
        </p>
      ) : (
        <AdminRequestList initialRequests={(requests || []) as BloodRequest[]} />
      )}
    </div>
  );
}
