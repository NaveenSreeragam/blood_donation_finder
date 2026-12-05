'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ResponseStatus } from '@/lib/types/database';

export interface ResponseRowWithDonor {
  id: string;
  status: ResponseStatus;
  responded_at: string | null;
  donor_id: string;
  donors: {
    full_name: string;
    blood_group: string;
    campus_name: string;
    class: string;
    division: string;
    phone: string;
    notifications_enabled: boolean;
    is_available?: boolean;
    is_active?: boolean;
  } | null;
}

interface AdminRequestResponsesProps {
  requestId: string;
  isActive: boolean;
  createdAt: string;
  initialResponses: ResponseRowWithDonor[];
}

const FOLLOW_UP_AFTER_MINUTES = 10;

function formatResponseStatus(status: ResponseStatus): string {
  switch (status) {
    case 'can_donate':
      return 'Can donate';
    case 'cannot_donate':
      return "Can't donate";
    case 'seen':
      return 'Seen (no answer yet)';
    case 'notified':
      return 'Notified (no response)';
  }
}

function formatTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminRequestResponses({
  requestId,
  isActive,
  createdAt,
  initialResponses,
}: AdminRequestResponsesProps) {
  const [responses, setResponses] =
    useState<ResponseRowWithDonor[]>(initialResponses);
  const [filter, setFilter] = useState('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const [resendingDonorId, setResendingDonorId] = useState<string | null>(null);
  const [resendMessage, setResendMessage] = useState('');
  const [error, setError] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const createdMs = new Date(createdAt).getTime();
  const isPastFollowUpWindow =
    isActive &&
    !Number.isNaN(createdMs) &&
    nowMs - createdMs >= FOLLOW_UP_AFTER_MINUTES * 60 * 1000;

  const needsFollowUp = useCallback(
    (status: ResponseStatus) =>
      isPastFollowUpWindow && (status === 'notified' || status === 'seen'),
    [isPastFollowUpWindow]
  );

  const refreshResponses = useCallback(async () => {
    setRefreshing(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/requests/${requestId}/responses`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not refresh responses.');
        return;
      }
      setResponses(data.responses || []);
    } catch {
      setError('Network error while refreshing responses.');
    } finally {
      setRefreshing(false);
    }
  }, [requestId]);

  async function handleResendAlert(donorId: string, donorName: string) {
    setResendingDonorId(donorId);
    setResendMessage('');
    setError('');
    try {
      const res = await fetch(`/api/admin/requests/${requestId}/resend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ donorId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || `Could not resend alert to ${donorName}.`);
        return;
      }
      setResendMessage(
        `Reminder notification resent to ${donorName} (${data.sent} device${data.sent === 1 ? '' : 's'}).`
      );
    } catch {
      setError(`Network error while resending alert to ${donorName}.`);
    } finally {
      setResendingDonorId(null);
    }
  }

  // Auto-refresh every 15 seconds while the request is active
  useEffect(() => {
    if (!isActive) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
      refreshResponses();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [isActive, refreshResponses]);

  const counts = useMemo(() => {
    let notified = responses.length;
    let seen = 0;
    let canDonate = 0;
    let cannotDonate = 0;
    let noResponse = 0;
    let followUp = 0;

    for (const r of responses) {
      if (needsFollowUp(r.status)) {
        followUp += 1;
      }
      if (r.status === 'seen') {
        seen += 1;
        noResponse += 1;
      } else if (r.status === 'can_donate') {
        canDonate += 1;
      } else if (r.status === 'cannot_donate') {
        cannotDonate += 1;
      } else {
        noResponse += 1;
      }
    }

    return { notified, seen, canDonate, cannotDonate, noResponse, followUp };
  }, [responses, needsFollowUp]);

  const filtered = useMemo(() => {
    const sorted = [...responses].sort((a, b) => {
      const order: Record<ResponseStatus, number> = {
        can_donate: 0,
        seen: 1,
        notified: 2,
        cannot_donate: 3,
      };
      return order[a.status] - order[b.status];
    });

    if (filter === 'ALL') return sorted;
    if (filter === 'FOLLOW_UP') {
      return sorted.filter((r) => needsFollowUp(r.status));
    }
    if (filter === 'NO_RESPONSE') {
      return sorted.filter(
        (r) => r.status === 'notified' || r.status === 'seen'
      );
    }
    return sorted.filter((r) => r.status === filter);
  }, [responses, filter, needsFollowUp]);

  return (
    <section
      aria-labelledby="responses-heading"
      className="space-y-3 rounded-[4px] border border-gray-300 bg-white p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="responses-heading"
            className="text-base font-bold text-[#1F2937]"
          >
            Donor alerts &amp; live responses
          </h2>
          <p className="text-xs text-gray-600">
            {isActive
              ? 'Updates automatically every 15 seconds.'
              : 'Final response list for this requirement.'}
          </p>
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={refreshResponses}
          className="min-h-[44px] cursor-pointer rounded-[4px] border border-gray-400 bg-white px-3 py-2 text-xs font-medium text-[#1F2937] hover:bg-gray-100 disabled:opacity-60"
        >
          {refreshing ? 'Refreshing...' : 'Refresh list'}
        </button>
      </div>

      {/* Plain summary table */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <div className="rounded-[4px] border border-gray-200 bg-gray-50 p-2">
          <p className="text-xs text-gray-600">Notified</p>
          <p className="text-lg font-bold text-[#1F2937]">{counts.notified}</p>
        </div>
        <div className="rounded-[4px] border border-gray-200 bg-gray-50 p-2">
          <p className="text-xs text-gray-600">Seen</p>
          <p className="text-lg font-bold text-[#1F2937]">{counts.seen}</p>
        </div>
        <div className="rounded-[4px] border border-gray-200 bg-gray-50 p-2">
          <p className="text-xs text-gray-600">Can donate</p>
          <p className="text-lg font-bold text-[#1F2937]">{counts.canDonate}</p>
        </div>
        <div className="rounded-[4px] border border-gray-200 bg-gray-50 p-2">
          <p className="text-xs text-gray-600">Cannot donate</p>
          <p className="text-lg font-bold text-[#1F2937]">
            {counts.cannotDonate}
          </p>
        </div>
        <div className="rounded-[4px] border border-gray-200 bg-gray-50 p-2">
          <p className="text-xs text-gray-600">No response</p>
          <p className="text-lg font-bold text-[#1F2937]">
            {counts.noResponse}
          </p>
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-[4px] border border-[#B3261E] bg-white p-2 text-xs text-[#B3261E]"
        >
          {error}
        </p>
      ) : null}

      {resendMessage ? (
        <p
          role="status"
          className="rounded-[4px] border border-gray-400 bg-gray-50 p-2 text-xs text-[#1F2937]"
        >
          {resendMessage}
        </p>
      ) : null}

      <div className="max-w-xs">
        <label
          htmlFor="response-filter"
          className="block text-xs font-medium text-[#1F2937]"
        >
          Filter responses
        </label>
        <select
          id="response-filter"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="mt-1 block min-h-[44px] w-full rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-sm text-[#1F2937]"
        >
          <option value="ALL">All ({counts.notified})</option>
          {counts.followUp > 0 ? (
            <option value="FOLLOW_UP">
              Needs follow-up ({counts.followUp})
            </option>
          ) : null}
          <option value="can_donate">Can donate ({counts.canDonate})</option>
          <option value="seen">Seen ({counts.seen})</option>
          <option value="NO_RESPONSE">No response ({counts.noResponse})</option>
          <option value="cannot_donate">
            Cannot donate ({counts.cannotDonate})
          </option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-gray-700">
          {responses.length === 0
            ? 'No eligible matching donors were found when this requirement was created.'
            : 'No donors match this filter.'}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-[4px] border border-gray-200">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-gray-300 bg-gray-50">
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Donor
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Group
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Phone
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Campus / Class
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Status
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Updated
                </th>
                {isActive ? (
                  <th className="px-3 py-2 font-semibold text-[#1F2937]">
                    Resend
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => {
                const isAvailable =
                  row.donors?.is_available !== false &&
                  row.donors?.is_active !== false;
                const canResend =
                  isActive &&
                  isAvailable &&
                  Boolean(row.donors?.notifications_enabled);
                const isResending = resendingDonorId === row.donor_id;

                return (
                <tr
                  key={row.id}
                  className="border-b border-gray-200 align-top last:border-b-0"
                >
                  <td className="px-3 py-2 font-medium text-[#1F2937]">
                    {row.donors?.full_name || 'Unknown donor'}
                  </td>
                  <td className="px-3 py-2 font-bold text-[#1F2937]">
                    {row.donors?.blood_group || '—'}
                  </td>
                  <td className="px-3 py-2">
                    {row.donors?.phone ? (
                      <a
                        href={`tel:${row.donors.phone}`}
                        className="text-[#1F2937] underline"
                      >
                        {row.donors.phone}
                      </a>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-700">
                    {row.donors
                      ? `${row.donors.campus_name} · ${row.donors.class} (${row.donors.division})`
                      : '—'}
                  </td>
                  <td className="px-3 py-2 font-medium text-[#1F2937]">
                    <div>{formatResponseStatus(row.status)}</div>
                    {needsFollowUp(row.status) ? (
                      <div className="mt-0.5 text-xs font-bold text-[#B3261E]">
                        Needs follow-up (10+ min)
                      </div>
                    ) : null}
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-700">
                    {formatTime(row.responded_at)}
                  </td>
                  {isActive ? (
                    <td className="px-3 py-2">
                      {canResend ? (
                        <button
                          type="button"
                          disabled={isResending}
                          onClick={() =>
                            handleResendAlert(
                              row.donor_id,
                              row.donors?.full_name || 'donor'
                            )
                          }
                          className="min-h-[36px] cursor-pointer rounded-[4px] border border-gray-400 bg-white px-2 py-1 text-xs font-medium text-[#1F2937] hover:bg-gray-100 disabled:opacity-50"
                        >
                          {isResending ? 'Sending...' : 'Resend alert'}
                        </button>
                      ) : (
                        <span className="text-xs text-gray-500">
                          {!isAvailable ? 'Unavailable' : 'Push off'}
                        </span>
                      )}
                    </td>
                  ) : null}
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
