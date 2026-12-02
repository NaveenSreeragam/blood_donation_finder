import { createSupabaseServerClient } from '@/lib/supabase/server';
import { PublicRequestList } from '@/components/PublicRequestList';
import type { BloodRequest } from '@/lib/types/database';

export const dynamic = 'force-dynamic';

export default async function PublicRequestsPage() {
  const supabase = await createSupabaseServerClient();

  // Public RLS policy exposes ONLY active blood_requests (zero donor data)
  const { data, error } = await supabase
    .from('blood_requests')
    .select(
      'id, organization_id, blood_group, units_needed, units_fulfilled, hospital_name, location, urgency, patient_note, contact_name, contact_phone, status, expires_at, created_by, created_at, updated_at'
    )
    .eq('status', 'active')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-[#1F2937]">
          Active Blood Requirements
        </h1>
        <p className="mt-1 text-sm text-gray-700">
          Verified blood requirements posted by NSS coordinators. No login is
          needed to view or call the coordinator.
        </p>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-[4px] border border-[#B3261E] bg-white p-3 text-sm text-[#B3261E]"
        >
          Could not load active requirements: {error.message}
        </p>
      ) : (
        <PublicRequestList initialRequests={(data || []) as BloodRequest[]} />
      )}
    </div>
  );
}
