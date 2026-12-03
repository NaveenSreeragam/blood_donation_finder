import { redirect } from 'next/navigation';
import { getAuthenticatedAdmin } from '@/lib/auth/require-admin';
import { AdminNav } from '@/components/AdminNav';
import { AdminSignOutButton } from '@/components/AdminSignOutButton';
import {
  AdminNotificationTable,
  type NotificationLogRow,
} from '@/components/AdminNotificationTable';

export const dynamic = 'force-dynamic';

export default async function AdminNotificationsPage() {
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

  const { data, error } = await supabase
    .from('notification_log')
    .select(
      'id, request_id, donor_id, channel, status, error, created_at, donors(full_name, blood_group), blood_requests(id, blood_group, hospital_name)'
    )
    .order('created_at', { ascending: false })
    .limit(200);

  return (
    <div className="space-y-4">
      <AdminNav
        coordinatorName={profile.full_name}
        isRoot={profile.role === 'root'}
      />

      <div>
        <h1 className="text-xl font-bold text-[#1F2937]">
          Notification History
        </h1>
        <p className="mt-1 text-sm text-gray-700">
          Recent push notifications sent to donors in your organization.
        </p>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-[4px] border border-[#B3261E] bg-white p-3 text-sm text-[#B3261E]"
        >
          Could not load notification history: {error.message}
        </p>
      ) : (
        <AdminNotificationTable
          initialLogs={(data || []) as unknown as NotificationLogRow[]}
        />
      )}
    </div>
  );
}
