import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getAuthenticatedRoot } from '@/lib/auth/require-admin';
import { RootNav } from '@/components/RootNav';
import { AdminSignOutButton } from '@/components/AdminSignOutButton';
import {
  AdminNotificationTable,
  type NotificationLogRow,
} from '@/components/AdminNotificationTable';
import {
  formatStatusLabel,
  formatUrgencyLabel,
} from '@/lib/requests/validation';
import type { RequestStatus, RequestUrgency } from '@/lib/types/database';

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

export default async function RootRequestsAndNotificationsPage() {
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

  const [requestsRes, logsRes] = await Promise.all([
    supabase
      .from('blood_requests')
      .select(
        'id, blood_group, units_needed, units_fulfilled, hospital_name, location, urgency, status, created_at, organizations(name), profiles!blood_requests_created_by_fkey(full_name)'
      )
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('notification_log')
      .select(
        'id, request_id, donor_id, channel, status, error, created_at, donors(full_name, blood_group), blood_requests(id, blood_group, hospital_name)'
      )
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  const requests = (requestsRes.data || []) as unknown as Array<{
    id: string;
    blood_group: string;
    units_needed: number;
    units_fulfilled: number;
    hospital_name: string;
    location: string;
    urgency: RequestUrgency;
    status: RequestStatus;
    created_at: string;
    organizations: { name: string } | null;
    profiles: { full_name: string } | null;
  }>;

  const logs = (logsRes.data || []) as unknown as NotificationLogRow[];

  return (
    <div className="space-y-8">
      <RootNav rootName={profile.full_name} />

      <div>
        <h1 className="text-xl font-bold text-[#1F2937]">
          All Blood Requirements &amp; Coordinator Notifications
        </h1>
        <p className="mt-1 text-sm text-gray-700">
          Full visibility of blood requirements posted and push notifications
          sent by coordinators across all colleges.
        </p>
      </div>

      {/* All blood requirements across all campuses */}
      <section aria-labelledby="root-requests-heading" className="space-y-3">
        <h2
          id="root-requests-heading"
          className="text-base font-bold text-[#1F2937]"
        >
          Blood requirements ({requests.length})
        </h2>

        {requestsRes.error ? (
          <p
            role="alert"
            className="rounded-[4px] border border-[#B3261E] bg-white p-3 text-sm text-[#B3261E]"
          >
            Could not load requirements: {requestsRes.error.message}
          </p>
        ) : requests.length === 0 ? (
          <div className="rounded-[4px] border border-gray-300 bg-white p-4 text-sm text-gray-700">
            No blood requirements have been posted yet.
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
                    Urgency / Status
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Hospital / Location
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Campus / Coordinator
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Units
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Created
                  </th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr
                    key={r.id}
                    className="border-b border-gray-200 align-top last:border-b-0"
                  >
                    <td className="px-3 py-2 font-bold text-[#1F2937]">
                      <Link
                        href={`/admin/requests/${r.id}`}
                        className="text-[#1F2937] underline"
                      >
                        {r.blood_group}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      <div
                        className={
                          r.urgency === 'critical'
                            ? 'font-bold text-[#B3261E]'
                            : 'font-medium text-[#1F2937]'
                        }
                      >
                        {formatUrgencyLabel(r.urgency)}
                      </div>
                      <div className="text-gray-600">
                        {formatStatusLabel(r.status)}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-[#1F2937]">
                      <div>{r.hospital_name}</div>
                      <div className="text-xs text-gray-600">{r.location}</div>
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-700">
                      <div>{r.organizations?.name || '—'}</div>
                      <div className="text-gray-600">
                        By {r.profiles?.full_name || 'Coordinator'}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-gray-700">
                      {r.units_fulfilled} / {r.units_needed}
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-700">
                      {formatDateTime(r.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* All notifications sent by coordinators */}
      <section
        aria-labelledby="root-notifications-heading"
        className="space-y-3"
      >
        <h2
          id="root-notifications-heading"
          className="text-base font-bold text-[#1F2937]"
        >
          Notifications sent by coordinators ({logs.length})
        </h2>

        {logsRes.error ? (
          <p
            role="alert"
            className="rounded-[4px] border border-[#B3261E] bg-white p-3 text-sm text-[#B3261E]"
          >
            Could not load notification logs: {logsRes.error.message}
          </p>
        ) : (
          <AdminNotificationTable initialLogs={logs} />
        )}
      </section>
    </div>
  );
}
