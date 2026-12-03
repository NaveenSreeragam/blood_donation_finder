import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getAuthenticatedAdmin } from '@/lib/auth/require-admin';
import { AdminNav } from '@/components/AdminNav';
import { AdminSignOutButton } from '@/components/AdminSignOutButton';
import { formatUrgencyLabel } from '@/lib/requests/validation';
import type { BloodRequest } from '@/lib/types/database';

export const dynamic = 'force-dynamic';

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default async function AdminDashboardPage() {
  const { supabase, user, profile, rawProfile } = await getAuthenticatedAdmin();
  if (!user) {
    redirect('/admin/login');
  }
  if (!profile) {
    return (
      <div className="space-y-4 rounded-[4px] border border-gray-300 bg-white p-4">
        <h1 className="text-lg font-bold text-[#1F2937]">
          {rawProfile?.approval_status === 'pending'
            ? 'Pending Root Approval'
            : rawProfile?.approval_status === 'rejected'
              ? 'Account Request Rejected'
              : 'Access denied'}
        </h1>
        <p className="text-sm text-gray-700">
          {rawProfile?.approval_status === 'pending'
            ? 'Your NSS coordinator account request is waiting for approval from the Root administrator. Please try again after approval.'
            : rawProfile?.approval_status === 'rejected'
              ? 'Your NSS coordinator account request was not approved by the Root administrator.'
              : 'Your account is not assigned as an approved NSS coordinator admin.'}
        </p>
        <AdminSignOutButton />
      </div>
    );
  }

  const [requestsRes, donorsRes] = await Promise.all([
    supabase
      .from('blood_requests')
      .select('*')
      .eq('status', 'active')
      .order('created_at', { ascending: false }),
    supabase
      .from('donors')
      .select('id, is_active, is_available, notifications_enabled'),
  ]);

  const activeRequests = (requestsRes.data || []) as BloodRequest[];
  const donors = donorsRes.data || [];

  const totalUnitsRemaining = activeRequests.reduce(
    (sum, r) => sum + Math.max(0, r.units_needed - r.units_fulfilled),
    0
  );
  const activeDonors = donors.filter((d) => d.is_active);
  const availableDonors = activeDonors.filter((d) => d.is_available);
  const pushEnabledDonors = activeDonors.filter((d) => d.notifications_enabled);

  return (
    <div className="space-y-6">
      <AdminNav
        coordinatorName={profile.full_name}
        isRoot={profile.role === 'root'}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-[#1F2937]">Dashboard</h1>
        <Link
          href="/admin/requests/new"
          className="inline-flex min-h-[44px] items-center rounded-[4px] bg-[#B3261E] px-4 py-2 text-sm font-medium text-white no-underline hover:bg-[#8F1D17]"
        >
          Create requirement
        </Link>
      </div>

      {/* Plain summary table */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-[4px] border border-gray-300 bg-white p-4">
          <p className="text-xs font-medium text-gray-600">
            Active requirements
          </p>
          <p className="mt-1 text-2xl font-bold text-[#1F2937]">
            {activeRequests.length}
          </p>
          <p className="mt-1 text-xs text-gray-600">
            {totalUnitsRemaining} unit{totalUnitsRemaining === 1 ? '' : 's'}{' '}
            remaining
          </p>
        </div>

        <div className="rounded-[4px] border border-gray-300 bg-white p-4">
          <p className="text-xs font-medium text-gray-600">Registered donors</p>
          <p className="mt-1 text-2xl font-bold text-[#1F2937]">
            {activeDonors.length}
          </p>
          <p className="mt-1 text-xs text-gray-600">
            {availableDonors.length} available · {pushEnabledDonors.length} push
            enabled
          </p>
        </div>
      </div>

      {/* Active requests overview */}
      <section aria-labelledby="dashboard-active-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2
            id="dashboard-active-heading"
            className="text-base font-bold text-[#1F2937]"
          >
            Active blood requirements
          </h2>
          <Link
            href="/admin/requests"
            className="text-sm font-medium text-[#1F2937] underline"
          >
            View all &amp; history
          </Link>
        </div>

        {requestsRes.error ? (
          <p
            role="alert"
            className="rounded-[4px] border border-[#B3261E] bg-white p-3 text-sm text-[#B3261E]"
          >
            Could not load requirements: {requestsRes.error.message}
          </p>
        ) : activeRequests.length === 0 ? (
          <div className="rounded-[4px] border border-gray-300 bg-white p-4 text-sm text-gray-700">
            No active blood requirements. Use &ldquo;Create requirement&rdquo;
            to post a new one.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-[4px] border border-gray-300 bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-gray-300 bg-gray-50">
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Blood group
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Urgency
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Hospital
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Units remaining
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Expires
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Manage
                  </th>
                </tr>
              </thead>
              <tbody>
                {activeRequests.map((req) => {
                  const remaining = Math.max(
                    0,
                    req.units_needed - req.units_fulfilled
                  );
                  return (
                    <tr
                      key={req.id}
                      className="border-b border-gray-200 last:border-b-0"
                    >
                      <td className="px-3 py-2 font-bold text-[#1F2937]">
                        {req.blood_group}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={
                            req.urgency === 'critical'
                              ? 'font-bold text-[#B3261E]'
                              : 'font-medium text-[#1F2937]'
                          }
                        >
                          {formatUrgencyLabel(req.urgency)}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-[#1F2937]">
                        <div>{req.hospital_name}</div>
                        <div className="text-xs text-gray-600">
                          {req.location}
                        </div>
                      </td>
                      <td className="px-3 py-2 font-medium text-[#1F2937]">
                        {remaining} of {req.units_needed}
                      </td>
                      <td className="px-3 py-2 text-xs text-gray-700">
                        {formatDateTime(req.expires_at)}
                      </td>
                      <td className="px-3 py-2">
                        <Link
                          href={`/admin/requests/${req.id}`}
                          className="text-sm font-medium text-[#1F2937] underline"
                        >
                          Edit / close
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
