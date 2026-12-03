'use client';

import { useState } from 'react';
import type { ApprovalStatus } from '@/lib/types/database';

export interface CoordinatorProfileRow {
  id: string;
  full_name: string;
  email: string | null;
  phone: string;
  role: 'admin' | 'root';
  approval_status: ApprovalStatus;
  created_at: string;
  organizations: {
    name: string;
    location: string;
  } | null;
}

interface RootApprovalsTableProps {
  initialCoordinators: CoordinatorProfileRow[];
}

function formatDate(iso: string): string {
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

export function RootApprovalsTable({
  initialCoordinators,
}: RootApprovalsTableProps) {
  const [rows, setRows] =
    useState<CoordinatorProfileRow[]>(initialCoordinators);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const pending = rows.filter((r) => r.approval_status === 'pending');
  const reviewed = rows.filter((r) => r.approval_status !== 'pending');

  async function updateApproval(
    row: CoordinatorProfileRow,
    status: 'approved' | 'rejected'
  ) {
    setBusyId(row.id);
    setError('');
    setStatusMessage('');

    try {
      const res = await fetch(`/api/root/approvals/${row.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not update approval status.');
        return;
      }

      setRows((prev) =>
        prev.map((item) =>
          item.id === row.id ? { ...item, approval_status: status } : item
        )
      );
      setStatusMessage(
        `${row.full_name} has been ${status === 'approved' ? 'approved' : 'rejected'}.`
      );
    } catch {
      setError('Network error while updating approval.');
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

      {statusMessage ? (
        <p
          role="status"
          className="rounded-[4px] border border-gray-400 bg-gray-50 p-3 text-sm text-[#1F2937]"
        >
          {statusMessage}
        </p>
      ) : null}

      {/* Pending approvals */}
      <section aria-labelledby="pending-approvals-heading" className="space-y-3">
        <h2
          id="pending-approvals-heading"
          className="text-base font-bold text-[#1F2937]"
        >
          Pending coordinator approval requests ({pending.length})
        </h2>

        {pending.length === 0 ? (
          <div className="rounded-[4px] border border-gray-300 bg-white p-4 text-sm text-gray-700">
            No pending coordinator sign-up requests right now.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-[4px] border border-gray-300 bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-gray-300 bg-gray-50">
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Name
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Campus name
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Email / Phone
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Requested
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {pending.map((row) => {
                  const isBusy = busyId === row.id;
                  return (
                    <tr
                      key={row.id}
                      className="border-b border-gray-200 align-top last:border-b-0"
                    >
                      <td className="px-3 py-2 font-medium text-[#1F2937]">
                        {row.full_name}
                      </td>
                      <td className="px-3 py-2 text-[#1F2937]">
                        <div>{row.organizations?.name || '—'}</div>
                        {row.organizations?.location ? (
                          <div className="text-xs text-gray-600">
                            {row.organizations.location}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-xs text-gray-700">
                        <div>{row.email || '—'}</div>
                        <div>{row.phone}</div>
                      </td>
                      <td className="px-3 py-2 text-xs text-gray-700">
                        {formatDate(row.created_at)}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => updateApproval(row, 'approved')}
                            className="min-h-[36px] cursor-pointer rounded-[4px] bg-[#B3261E] px-3 py-1 text-xs font-medium text-white hover:bg-[#8F1D17] disabled:opacity-50"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => updateApproval(row, 'rejected')}
                            className="min-h-[36px] cursor-pointer rounded-[4px] border border-gray-400 bg-white px-3 py-1 text-xs font-medium text-[#1F2937] hover:bg-gray-100 disabled:opacity-50"
                          >
                            Reject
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

      {/* Approved & Rejected coordinators */}
      <section aria-labelledby="reviewed-coords-heading" className="space-y-3">
        <h2
          id="reviewed-coords-heading"
          className="text-base font-bold text-[#1F2937]"
        >
          Reviewed coordinators ({reviewed.length})
        </h2>

        {reviewed.length === 0 ? (
          <div className="rounded-[4px] border border-gray-300 bg-white p-4 text-sm text-gray-700">
            No reviewed coordinator accounts yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-[4px] border border-gray-300 bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-gray-300 bg-gray-50">
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Name
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Campus name
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Email / Phone
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Status
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Change
                  </th>
                </tr>
              </thead>
              <tbody>
                {reviewed.map((row) => {
                  const isBusy = busyId === row.id;
                  return (
                    <tr
                      key={row.id}
                      className="border-b border-gray-200 align-top last:border-b-0"
                    >
                      <td className="px-3 py-2 font-medium text-[#1F2937]">
                        {row.full_name}
                      </td>
                      <td className="px-3 py-2 text-gray-700">
                        {row.organizations?.name || '—'}
                      </td>
                      <td className="px-3 py-2 text-xs text-gray-700">
                        <div>{row.email || '—'}</div>
                        <div>{row.phone}</div>
                      </td>
                      <td className="px-3 py-2 font-medium capitalize text-[#1F2937]">
                        {row.approval_status}
                      </td>
                      <td className="px-3 py-2">
                        {row.approval_status === 'approved' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => updateApproval(row, 'rejected')}
                            className="min-h-[36px] cursor-pointer rounded-[4px] border border-gray-400 bg-white px-2 py-1 text-xs text-[#1F2937] hover:bg-gray-100 disabled:opacity-50"
                          >
                            Revoke
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => updateApproval(row, 'approved')}
                            className="min-h-[36px] cursor-pointer rounded-[4px] border border-gray-400 bg-white px-2 py-1 text-xs text-[#1F2937] hover:bg-gray-100 disabled:opacity-50"
                          >
                            Approve
                          </button>
                        )}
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
