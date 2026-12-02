import Link from 'next/link';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { formatUrgencyLabel } from '@/lib/requests/validation';
import { DonorResponseActions } from '@/components/DonorResponseActions';
import type { BloodRequest } from '@/lib/types/database';

export const dynamic = 'force-dynamic';

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default async function BloodRequestDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const supabase = await createSupabaseServerClient();

  // Public RLS policy exposes ONLY active blood_requests (no donor data exists here)
  const { data, error } = await supabase
    .from('blood_requests')
    .select(
      'id, blood_group, units_needed, units_fulfilled, hospital_name, location, urgency, patient_note, contact_name, contact_phone, status, expires_at, created_at'
    )
    .eq('id', id)
    .eq('status', 'active')
    .single();

  if (error || !data) {
    return (
      <div className="space-y-4 rounded-[4px] border border-gray-300 bg-white p-4">
        <h1 className="text-lg font-bold text-[#1F2937]">
          Requirement no longer active
        </h1>
        <p className="text-sm text-gray-700">
          This blood requirement has already been fulfilled, closed, or expired.
          Thank you for checking.
        </p>
        <Link
          href="/requests"
          className="inline-flex min-h-[44px] items-center rounded-[4px] border border-gray-400 bg-white px-4 py-2 text-sm font-medium text-[#1F2937] no-underline hover:bg-gray-100"
        >
          Back to active requirements
        </Link>
      </div>
    );
  }

  const req = data as BloodRequest;
  const unitsRemaining = Math.max(0, req.units_needed - req.units_fulfilled);

  return (
    <div className="space-y-4">
      <div>
        <Link
          href="/requests"
          className="inline-flex min-h-[44px] items-center text-sm font-medium text-[#1F2937] underline"
        >
          Back to active requirements
        </Link>
      </div>

      <div className="rounded-[4px] border border-gray-300 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 pb-3">
          <h1 className="text-xl font-bold text-[#1F2937]">
            {req.blood_group} Blood Requirement
          </h1>
          <span
            className={
              req.urgency === 'critical'
                ? 'rounded-[4px] border border-[#B3261E] px-2 py-1 text-xs font-bold text-[#B3261E]'
                : 'rounded-[4px] border border-gray-400 px-2 py-1 text-xs font-medium text-[#1F2937]'
            }
          >
            {formatUrgencyLabel(req.urgency)}
          </span>
        </div>

        <dl className="mt-4 grid grid-cols-1 gap-3 text-sm md:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-gray-600">Hospital</dt>
            <dd className="mt-0.5 font-medium text-[#1F2937]">
              {req.hospital_name}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium text-gray-600">Location</dt>
            <dd className="mt-0.5 text-[#1F2937]">{req.location}</dd>
          </div>

          <div>
            <dt className="text-xs font-medium text-gray-600">Units needed</dt>
            <dd className="mt-0.5 font-bold text-[#1F2937]">
              {unitsRemaining} remaining ({req.units_fulfilled} of{' '}
              {req.units_needed} fulfilled)
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium text-gray-600">Valid until</dt>
            <dd className="mt-0.5 text-[#1F2937]">
              {formatDateTime(req.expires_at)}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium text-gray-600">
              Coordinator / Contact
            </dt>
            <dd className="mt-0.5 text-[#1F2937]">
              {req.contact_name} ({req.contact_phone})
            </dd>
          </div>

          {req.patient_note ? (
            <div className="md:col-span-2">
              <dt className="text-xs font-medium text-gray-600">Note</dt>
              <dd className="mt-0.5 text-[#1F2937]">{req.patient_note}</dd>
            </div>
          ) : null}
        </dl>

        <div className="mt-4 border-t border-gray-200 pt-4">
          <a
            href={`tel:${req.contact_phone}`}
            className="inline-flex min-h-[44px] items-center rounded-[4px] border border-gray-400 bg-white px-4 py-2 text-sm font-medium text-[#1F2937] no-underline hover:bg-gray-100"
          >
            Call coordinator ({req.contact_phone})
          </a>
        </div>
      </div>

      <DonorResponseActions requestId={req.id} />
    </div>
  );
}
