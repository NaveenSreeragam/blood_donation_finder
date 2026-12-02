'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  formatStatusLabel,
  formatUrgencyLabel,
} from '@/lib/requests/validation';
import type { BloodRequest } from '@/lib/types/database';

interface AdminRequestListProps {
  initialRequests: BloodRequest[];
}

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

export function AdminRequestList({ initialRequests }: AdminRequestListProps) {
  const [requests, setRequests] = useState<BloodRequest[]>(initialRequests);

  useEffect(() => {
    setRequests(initialRequests);
  }, [initialRequests]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [statusBanner, setStatusBanner] = useState('');

  const activeRequests = requests.filter((r) => r.status === 'active');
  const historyRequests = requests.filter((r) => r.status !== 'active');

  async function handleAddUnit(req: BloodRequest) {
    setBusyId(req.id);
    setError('');
    setStatusBanner('');

    try {
      const nextFulfilled = req.units_fulfilled + 1;
      const res = await fetch(`/api/admin/requests/${req.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'units',
          unitsFulfilled: nextFulfilled,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not update units.');
        return;
      }
      setRequests((prev) =>
        prev.map((item) => (item.id === req.id ? data.request : item))
      );
      setStatusBanner(
        data.request.status === 'fulfilled'
          ? `${req.blood_group} at ${req.hospital_name} is now Fulfilled.`
          : `Updated fulfilled units for ${req.blood_group} at ${req.hospital_name}.`
      );
    } catch {
      setError('Network error while updating units.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleClose(req: BloodRequest) {
    const confirmed = window.confirm(
      `Close the ${req.blood_group} requirement at ${req.hospital_name}?`
    );
    if (!confirmed) return;

    setBusyId(req.id);
    setError('');
    setStatusBanner('');

    try {
      const res = await fetch(`/api/admin/requests/${req.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'close' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not close requirement.');
        return;
      }
      setRequests((prev) =>
        prev.map((item) => (item.id === req.id ? data.request : item))
      );
      setStatusBanner(
        `Closed ${req.blood_group} requirement at ${req.hospital_name}.`
      );
    } catch {
      setError('Network error while closing requirement.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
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

      {/* Active Requirements */}
      <section aria-labelledby="active-requests-heading" className="space-y-3">
        <h2
          id="active-requests-heading"
          className="text-base font-bold text-[#1F2937]"
        >
          Active requirements ({activeRequests.length})
        </h2>

        {activeRequests.length === 0 ? (
          <div className="rounded-[4px] border border-gray-300 bg-white p-4 text-sm text-gray-700">
            There are no active blood requirements right now.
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
                    Hospital / Location
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Units remaining
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Expires
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {activeRequests.map((req) => {
                  const remaining = Math.max(
                    0,
                    req.units_needed - req.units_fulfilled
                  );
                  const isBusy = busyId === req.id;

                  return (
                    <tr
                      key={req.id}
                      className="border-b border-gray-200 align-top last:border-b-0"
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
                        <div className="font-medium">{req.hospital_name}</div>
                        <div className="text-xs text-gray-600">
                          {req.location}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-[#1F2937]">
                        <div className="font-bold">{remaining} remaining</div>
                        <div className="text-xs text-gray-600">
                          {req.units_fulfilled} / {req.units_needed} fulfilled
                        </div>
                      </td>
                      <td className="px-3 py-2 text-xs text-gray-700">
                        {formatDateTime(req.expires_at)}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAddUnit(req)}
                            className="min-h-[36px] cursor-pointer rounded-[4px] border border-gray-400 bg-white px-2 py-1 text-xs text-[#1F2937] hover:bg-gray-100 disabled:opacity-50"
                          >
                            +1 unit fulfilled
                          </button>
                          <Link
                            href={`/admin/requests/${req.id}`}
                            className="inline-flex min-h-[36px] items-center rounded-[4px] border border-gray-400 bg-white px-2 py-1 text-xs text-[#1F2937] no-underline hover:bg-gray-100"
                          >
                            Edit
                          </Link>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleClose(req)}
                            className="min-h-[36px] cursor-pointer rounded-[4px] border border-[#B3261E] bg-white px-2 py-1 text-xs text-[#B3261E] hover:bg-gray-100 disabled:opacity-50"
                          >
                            Close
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
      </section>

      {/* History */}
      <section aria-labelledby="history-requests-heading" className="space-y-3">
        <h2
          id="history-requests-heading"
          className="text-base font-bold text-[#1F2937]"
        >
          History ({historyRequests.length})
        </h2>

        {historyRequests.length === 0 ? (
          <div className="rounded-[4px] border border-gray-300 bg-white p-4 text-sm text-gray-700">
            No past requirements yet.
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
                    Status
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Hospital / Location
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Units
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Updated
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    View
                  </th>
                </tr>
              </thead>
              <tbody>
                {historyRequests.map((req) => (
                  <tr
                    key={req.id}
                    className="border-b border-gray-200 align-top last:border-b-0"
                  >
                    <td className="px-3 py-2 font-bold text-[#1F2937]">
                      {req.blood_group}
                    </td>
                    <td className="px-3 py-2 text-[#1F2937]">
                      {formatStatusLabel(req.status)}
                    </td>
                    <td className="px-3 py-2 text-gray-700">
                      <div>{req.hospital_name}</div>
                      <div className="text-xs text-gray-600">
                        {req.location}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-gray-700">
                      {req.units_fulfilled} / {req.units_needed}
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-700">
                      {formatDateTime(req.updated_at)}
                    </td>
                    <td className="px-3 py-2">
                      <Link
                        href={`/admin/requests/${req.id}`}
                        className="text-xs text-[#1F2937] underline"
                      >
                        Details
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
