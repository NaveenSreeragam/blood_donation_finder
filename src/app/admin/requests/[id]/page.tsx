import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getAuthenticatedAdmin } from '@/lib/auth/require-admin';
import { AdminNav } from '@/components/AdminNav';
import { AdminSignOutButton } from '@/components/AdminSignOutButton';
import { BloodRequestForm } from '@/components/BloodRequestForm';
import {
  AdminRequestResponses,
  type ResponseRowWithDonor,
} from '@/components/AdminRequestResponses';
import type { BloodRequest } from '@/lib/types/database';

export const dynamic = 'force-dynamic';

export default async function EditBloodRequestPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string; eligible?: string; sent?: string }>;
}) {
  const { id } = await props.params;
  const search = await props.searchParams;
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

  const [requestRes, responsesRes] = await Promise.all([
    supabase.from('blood_requests').select('*').eq('id', id).single(),
    supabase
      .from('request_responses')
      .select(
        'id, status, responded_at, donor_id, donors(full_name, blood_group, campus_name, class, division, phone, notifications_enabled, is_available, is_active)'
      )
      .eq('request_id', id)
      .order('responded_at', { ascending: false, nullsFirst: false }),
  ]);

  if (requestRes.error || !requestRes.data) {
    return (
      <div className="space-y-4">
        <AdminNav
        coordinatorName={profile.full_name}
        isRoot={profile.role === 'root'}
      />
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

  const req = requestRes.data as BloodRequest;
  const initialResponses = (responsesRes.data || []) as unknown as ResponseRowWithDonor[];

  return (
    <div className="space-y-6">
      <AdminNav
        coordinatorName={profile.full_name}
        isRoot={profile.role === 'root'}
      />

      <div>
        <h1 className="text-xl font-bold text-[#1F2937]">
          {req.blood_group} Requirement — {req.hospital_name}
        </h1>
        <p className="mt-1 text-sm text-gray-700">
          Track live donor responses, update fulfilled units, edit details, or
          close this requirement.
        </p>
      </div>

      {search.created === '1' ? (
        <p
          role="status"
          className="rounded-[4px] border border-gray-400 bg-gray-50 p-3 text-sm text-[#1F2937]"
        >
          Requirement created. Found{' '}
          <strong>{search.eligible || '0'}</strong> eligible matching donor(s)
          and sent <strong>{search.sent || '0'}</strong> push notification(s).
        </p>
      ) : null}

      <AdminRequestResponses
        requestId={req.id}
        isActive={req.status === 'active'}
        createdAt={req.created_at}
        initialResponses={initialResponses}
      />

      <BloodRequestForm mode="edit" initialRequest={req} />
    </div>
  );
}
