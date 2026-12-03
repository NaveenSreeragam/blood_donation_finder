import { redirect } from 'next/navigation';
import { getAuthenticatedRoot } from '@/lib/auth/require-admin';
import { RootNav } from '@/components/RootNav';
import { AdminSignOutButton } from '@/components/AdminSignOutButton';
import {
  RootApprovalsTable,
  type CoordinatorProfileRow,
} from '@/components/RootApprovalsTable';

export const dynamic = 'force-dynamic';

export default async function RootHomePage() {
  const { supabase, user, profile, isRoot } = await getAuthenticatedRoot();

  if (!user) {
    redirect('/admin/login');
  }

  if (!isRoot || !profile) {
    return (
      <div className="space-y-4 rounded-[4px] border border-gray-300 bg-white p-4">
        <h1 className="text-lg font-bold text-[#1F2937]">
          Root access required
        </h1>
        <p className="text-sm text-gray-700">
          This area is restricted to the Root administrator.
        </p>
        <AdminSignOutButton />
      </div>
    );
  }

  const [coordinatorsRes, donorsCountRes, activeReqsRes] = await Promise.all([
    supabase
      .from('profiles')
      .select(
        'id, full_name, email, phone, role, approval_status, created_at, organizations(name, location)'
      )
      .eq('role', 'admin')
      .order('created_at', { ascending: false }),
    supabase.from('donors').select('id', { count: 'exact', head: true }),
    supabase
      .from('blood_requests')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'active'),
  ]);

  const coordinators = (coordinatorsRes.data ||
    []) as unknown as CoordinatorProfileRow[];
  const pendingCount = coordinators.filter(
    (c) => c.approval_status === 'pending'
  ).length;
  const approvedCount = coordinators.filter(
    (c) => c.approval_status === 'approved'
  ).length;

  return (
    <div className="space-y-6">
      <RootNav rootName={profile.full_name} />

      <div>
        <h1 className="text-xl font-bold text-[#1F2937]">
          Coordinator Approvals
        </h1>
        <p className="mt-1 text-sm text-gray-700">
          Approve or reject NSS coordinator sign-up requests across all
          colleges.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-[4px] border border-gray-300 bg-white p-3">
          <p className="text-xs text-gray-600">Pending approvals</p>
          <p className="mt-1 text-xl font-bold text-[#1F2937]">
            {pendingCount}
          </p>
        </div>
        <div className="rounded-[4px] border border-gray-300 bg-white p-3">
          <p className="text-xs text-gray-600">Approved coordinators</p>
          <p className="mt-1 text-xl font-bold text-[#1F2937]">
            {approvedCount}
          </p>
        </div>
        <div className="rounded-[4px] border border-gray-300 bg-white p-3">
          <p className="text-xs text-gray-600">Total donors (all campuses)</p>
          <p className="mt-1 text-xl font-bold text-[#1F2937]">
            {donorsCountRes.count ?? 0}
          </p>
        </div>
        <div className="rounded-[4px] border border-gray-300 bg-white p-3">
          <p className="text-xs text-gray-600">Active requirements</p>
          <p className="mt-1 text-xl font-bold text-[#1F2937]">
            {activeReqsRes.count ?? 0}
          </p>
        </div>
      </div>

      {coordinatorsRes.error ? (
        <p
          role="alert"
          className="rounded-[4px] border border-[#B3261E] bg-white p-3 text-sm text-[#B3261E]"
        >
          Could not load coordinators: {coordinatorsRes.error.message}
        </p>
      ) : (
        <RootApprovalsTable initialCoordinators={coordinators} />
      )}
    </div>
  );
}
