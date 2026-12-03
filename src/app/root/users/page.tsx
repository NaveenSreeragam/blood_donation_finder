import { redirect } from 'next/navigation';
import { getAuthenticatedRoot } from '@/lib/auth/require-admin';
import { RootNav } from '@/components/RootNav';
import { AdminSignOutButton } from '@/components/AdminSignOutButton';
import {
  RootUsersTable,
  type UnifiedUserRow,
} from '@/components/RootUsersTable';

export const dynamic = 'force-dynamic';

export default async function RootUsersPage() {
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

  const [profilesRes, donorsRes] = await Promise.all([
    supabase
      .from('profiles')
      .select(
        'id, full_name, email, phone, role, approval_status, created_at, organizations(name, location)'
      )
      .order('created_at', { ascending: false }),
    supabase
      .from('donors')
      .select(
        'id, full_name, campus_name, blood_group, phone, is_available, is_active, notifications_enabled, created_at'
      )
      .order('created_at', { ascending: false }),
  ]);

  const unified: UnifiedUserRow[] = [];

  for (const p of (profilesRes.data || []) as unknown as Array<{
    id: string;
    full_name: string;
    email: string | null;
    phone: string;
    role: 'admin' | 'root';
    approval_status: string;
    created_at: string;
    organizations: { name: string; location: string } | null;
  }>) {
    const campusLabel = p.organizations
      ? p.organizations.location
        ? `${p.organizations.name} (${p.organizations.location})`
        : p.organizations.name
      : '—';

    unified.push({
      id: p.id,
      name: p.full_name,
      userType:
        p.role === 'root'
          ? 'root'
          : p.approval_status === 'approved'
            ? 'admin'
            : 'pending_admin',
      roleLabel:
        p.role === 'root'
          ? 'Root'
          : p.approval_status === 'approved'
            ? 'Coordinator (Admin)'
            : 'Coordinator (Pending/Rejected)',
      campusName: campusLabel,
      phone: p.phone,
      email: p.email,
      bloodGroup: null,
      statusLabel:
        p.role === 'root'
          ? 'Active (Root)'
          : p.approval_status === 'approved'
            ? 'Approved'
            : p.approval_status === 'pending'
              ? 'Pending approval'
              : 'Rejected',
      createdAt: p.created_at,
    });
  }

  for (const d of (donorsRes.data || []) as Array<{
    id: string;
    full_name: string;
    campus_name: string;
    blood_group: string;
    phone: string;
    is_available: boolean;
    is_active: boolean;
    notifications_enabled: boolean;
    created_at: string;
  }>) {
    unified.push({
      id: d.id,
      name: d.full_name,
      userType: 'donor',
      roleLabel: 'Donor',
      campusName: d.campus_name,
      phone: d.phone,
      email: null,
      bloodGroup: d.blood_group,
      statusLabel: !d.is_active
        ? 'Deactivated'
        : d.is_available
          ? `Available${d.notifications_enabled ? ' · Push On' : ''}`
          : 'Unavailable',
      createdAt: d.created_at,
    });
  }

  return (
    <div className="space-y-4">
      <RootNav rootName={profile.full_name} />

      <div>
        <h1 className="text-xl font-bold text-[#1F2937]">
          All Users (Across All Campuses)
        </h1>
        <p className="mt-1 text-sm text-gray-700">
          Filter by role (Admins, Donors, Pending Admins, Root) and sort or
          search across all registered colleges.
        </p>
      </div>

      <RootUsersTable users={unified} />
    </div>
  );
}
