'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BLOOD_GROUPS } from '@/config/college';
import type { Donor } from '@/lib/types/database';

interface AdminDonorTableProps {
  initialDonors: Donor[];
  eligibilityDays: number;
}

function isEligibleByDate(
  lastDonationDate: string | null,
  eligibilityDays: number
): boolean {
  if (!lastDonationDate) return true;
  const last = new Date(`${lastDonationDate}T00:00:00Z`);
  const cutoff = new Date();
  cutoff.setUTCHours(0, 0, 0, 0);
  cutoff.setUTCDate(cutoff.getUTCDate() - eligibilityDays);
  return last <= cutoff;
}

export function AdminDonorTable({
  initialDonors,
  eligibilityDays,
}: AdminDonorTableProps) {
  const router = useRouter();
  const [donors, setDonors] = useState<Donor[]>(initialDonors);

  useEffect(() => {
    setDonors(initialDonors);
  }, [initialDonors]);
  const [bloodGroupFilter, setBloodGroupFilter] = useState('ALL');
  const [availabilityFilter, setAvailabilityFilter] = useState('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [statusBanner, setStatusBanner] = useState('');
  const [resetKeyBanner, setResetKeyBanner] = useState<{
    donorName: string;
    donorId: string;
    editKey: string;
  } | null>(null);

  const filteredDonors = useMemo(() => {
    return donors.filter((donor) => {
      if (bloodGroupFilter !== 'ALL' && donor.blood_group !== bloodGroupFilter) {
        return false;
      }
      if (availabilityFilter === 'AVAILABLE' && !donor.is_available) {
        return false;
      }
      if (availabilityFilter === 'UNAVAILABLE' && donor.is_available) {
        return false;
      }
      return true;
    });
  }, [donors, bloodGroupFilter, availabilityFilter]);

  async function updateDonor(
    donorId: string,
    payload: { is_active?: boolean; is_available?: boolean }
  ) {
    setBusyId(donorId);
    setError('');
    try {
      const res = await fetch(`/api/admin/donors/${donorId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not update donor.');
        return;
      }
      setDonors((prev) =>
        prev.map((item) =>
          item.id === donorId ? { ...item, ...data.donor } : item
        )
      );
    } catch {
      setError('Network error while updating donor.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleResetEditKey(donor: Donor) {
    const confirmed = window.confirm(
      `Reset device edit key for ${donor.full_name}? Their old key will stop working.`
    );
    if (!confirmed) return;

    setBusyId(donor.id);
    setError('');
    setResetKeyBanner(null);

    try {
      const res = await fetch(`/api/admin/donors/${donor.id}/reset-edit-key`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not reset edit key.');
        return;
      }
      setResetKeyBanner({
        donorName: donor.full_name,
        donorId: data.donorId,
        editKey: data.editKey,
      });
    } catch {
      setError('Network error while resetting edit key.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSendTestPush(donor: Donor) {
    setBusyId(donor.id);
    setError('');
    setStatusBanner('');

    try {
      const res = await fetch('/api/admin/push/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ donorId: donor.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not send test push notification.');
        return;
      }
      setStatusBanner(
        `Test push sent to ${donor.full_name} (${data.sent} device${data.sent === 1 ? '' : 's'}).`
      );
    } catch {
      setError('Network error while sending test push.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteDonor(donor: Donor) {
    const confirmed = window.confirm(
      `Permanently delete ${donor.full_name} (${donor.phone}) from the donor registry?`
    );
    if (!confirmed) return;

    setBusyId(donor.id);
    setError('');

    try {
      const res = await fetch(`/api/admin/donors/${donor.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not delete donor.');
        return;
      }
      setDonors((prev) => prev.filter((item) => item.id !== donor.id));
    } catch {
      setError('Network error while deleting donor.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="grid grid-cols-1 gap-4 rounded-[4px] border border-gray-300 bg-white p-4 md:grid-cols-2">
        <div>
          <label
            htmlFor="filter-blood-group"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Filter by blood group
          </label>
          <select
            id="filter-blood-group"
            value={bloodGroupFilter}
            onChange={(e) => setBloodGroupFilter(e.target.value)}
            className="mt-1 block min-h-[44px] w-full rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-sm text-[#1F2937]"
          >
            <option value="ALL">All blood groups</option>
            {BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>
                {bg}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-availability"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Filter by availability
          </label>
          <select
            id="filter-availability"
            value={availabilityFilter}
            onChange={(e) => setAvailabilityFilter(e.target.value)}
            className="mt-1 block min-h-[44px] w-full rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-sm text-[#1F2937]"
          >
            <option value="ALL">All</option>
            <option value="AVAILABLE">Available</option>
            <option value="UNAVAILABLE">Unavailable</option>
          </select>
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-[4px] border border-[#B3261E] bg-white p-3 text-sm text-[#B3261E]"
        >
          {error}
        </p>
      ) : null}

      {statusBanner ? (
        <p
          role="status"
          className="rounded-[4px] border border-gray-400 bg-gray-50 p-3 text-sm text-[#1F2937]"
        >
          {statusBanner}
        </p>
      ) : null}

      {resetKeyBanner ? (
        <div
          role="status"
          className="rounded-[4px] border border-gray-400 bg-gray-50 p-4 text-sm text-[#1F2937]"
        >
          <p className="font-bold">
            New edit key generated for {resetKeyBanner.donorName}
          </p>
          <p className="mt-1">
            Share this key only with the donor. It will not be shown again:
          </p>
          <p className="mt-2 break-all rounded-[4px] border border-gray-300 bg-white p-2 font-mono text-xs">
            {resetKeyBanner.editKey}
          </p>
          <button
            type="button"
            onClick={() => setResetKeyBanner(null)}
            className="mt-3 min-h-[44px] cursor-pointer rounded-[4px] border border-gray-400 bg-white px-3 py-1 text-xs font-medium text-[#1F2937] hover:bg-gray-100"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-700">
          Showing <strong>{filteredDonors.length}</strong> of{' '}
          <strong>{donors.length}</strong> registered donors (eligibility
          window: {eligibilityDays} days).
        </p>
        <button
          type="button"
          onClick={() => router.refresh()}
          className="min-h-[36px] cursor-pointer rounded-[4px] border border-gray-400 bg-white px-3 py-1 text-xs font-medium text-[#1F2937] hover:bg-gray-100"
        >
          Refresh list
        </button>
      </div>

      {filteredDonors.length === 0 ? (
        <div className="rounded-[4px] border border-gray-300 bg-white p-6 text-sm text-gray-700">
          No donors match the selected filters.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[4px] border border-gray-300 bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-gray-300 bg-gray-50">
                <th className="px-3 py-2 font-semibold text-[#1F2937]">Name</th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Blood group
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Phone
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Campus name / Class
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Last donation
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Status
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredDonors.map((donor) => {
                const dateEligible = isEligibleByDate(
                  donor.last_donation_date,
                  eligibilityDays
                );
                const isBusy = busyId === donor.id;

                return (
                  <tr
                    key={donor.id}
                    className="border-b border-gray-200 align-top last:border-b-0"
                  >
                    <td className="px-3 py-2 font-medium text-[#1F2937]">
                      {donor.full_name}
                    </td>
                    <td className="px-3 py-2 font-bold text-[#1F2937]">
                      {donor.blood_group}
                    </td>
                    <td className="px-3 py-2">
                      <a
                        href={`tel:${donor.phone}`}
                        className="text-[#1F2937] underline"
                      >
                        {donor.phone}
                      </a>
                    </td>
                    <td className="px-3 py-2 text-gray-700">
                      <div>{donor.campus_name}</div>
                      <div className="text-xs text-gray-600">
                        {donor.class} / Div {donor.division} / {donor.year} /{' '}
                        {donor.semester}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-gray-700">
                      <div>{donor.last_donation_date || 'Never'}</div>
                      {!dateEligible ? (
                        <div className="text-xs text-gray-600">
                          Within {eligibilityDays}-day wait
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-xs text-[#1F2937]">
                      <div>
                        {donor.is_available ? 'Available' : 'Unavailable'}
                      </div>
                      <div className="text-gray-600">
                        {donor.is_active ? 'Active' : 'Deactivated'}
                      </div>
                      <div className="text-gray-600">
                        Push: {donor.notifications_enabled ? 'Enabled' : 'Off'}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-2">
                        {donor.notifications_enabled ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSendTestPush(donor)}
                            className="min-h-[36px] cursor-pointer rounded-[4px] bg-[#B3261E] px-2 py-1 text-xs font-medium text-white hover:bg-[#8F1D17] disabled:opacity-50"
                          >
                            Send test push
                          </button>
                        ) : null}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            updateDonor(donor.id, {
                              is_available: !donor.is_available,
                            })
                          }
                          className="min-h-[36px] cursor-pointer rounded-[4px] border border-gray-400 bg-white px-2 py-1 text-xs text-[#1F2937] hover:bg-gray-100 disabled:opacity-50"
                        >
                          {donor.is_available
                            ? 'Mark unavailable'
                            : 'Mark available'}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            updateDonor(donor.id, {
                              is_active: !donor.is_active,
                            })
                          }
                          className="min-h-[36px] cursor-pointer rounded-[4px] border border-gray-400 bg-white px-2 py-1 text-xs text-[#1F2937] hover:bg-gray-100 disabled:opacity-50"
                        >
                          {donor.is_active ? 'Deactivate' : 'Reactivate'}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleResetEditKey(donor)}
                          className="min-h-[36px] cursor-pointer rounded-[4px] border border-gray-400 bg-white px-2 py-1 text-xs text-[#1F2937] hover:bg-gray-100 disabled:opacity-50"
                        >
                          Reset edit key
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteDonor(donor)}
                          className="min-h-[36px] cursor-pointer rounded-[4px] border border-[#B3261E] bg-white px-2 py-1 text-xs text-[#B3261E] hover:bg-gray-100 disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
