'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { NotificationStatus } from '@/lib/types/database';

export interface NotificationLogRow {
  id: string;
  request_id: string | null;
  donor_id: string;
  channel: string;
  status: NotificationStatus;
  error: string | null;
  created_at: string;
  donors: {
    full_name: string;
    blood_group: string;
  } | null;
  blood_requests: {
    id: string;
    blood_group: string;
    hospital_name: string;
  } | null;
}

interface AdminNotificationTableProps {
  initialLogs: NotificationLogRow[];
}

function formatStatus(status: NotificationStatus): string {
  switch (status) {
    case 'sent':
      return 'Sent';
    case 'failed':
      return 'Failed';
    case 'retried':
      return 'Retried';
    case 'queued':
      return 'Queued';
  }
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

export function AdminNotificationTable({
  initialLogs,
}: AdminNotificationTableProps) {
  const [statusFilter, setStatusFilter] = useState('ALL');

  const filteredLogs = useMemo(() => {
    if (statusFilter === 'ALL') return initialLogs;
    return initialLogs.filter((row) => row.status === statusFilter);
  }, [initialLogs, statusFilter]);

  return (
    <div className="space-y-4">
      <div className="max-w-xs rounded-[4px] border border-gray-300 bg-white p-4">
        <label
          htmlFor="notification-status-filter"
          className="block text-sm font-medium text-[#1F2937]"
        >
          Filter by status
        </label>
        <select
          id="notification-status-filter"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="mt-1 block min-h-[44px] w-full rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-sm text-[#1F2937]"
        >
          <option value="ALL">All ({initialLogs.length})</option>
          <option value="sent">Sent</option>
          <option value="failed">Failed</option>
          <option value="retried">Retried</option>
        </select>
      </div>

      <p className="text-sm text-gray-700">
        Showing <strong>{filteredLogs.length}</strong> of{' '}
        <strong>{initialLogs.length}</strong> notification log entries.
      </p>

      {filteredLogs.length === 0 ? (
        <div className="rounded-[4px] border border-gray-300 bg-white p-6 text-sm text-gray-700">
          {initialLogs.length === 0
            ? 'No notifications have been sent yet.'
            : 'No notification entries match the selected status.'}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[4px] border border-gray-300 bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-gray-300 bg-gray-50">
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Donor
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Blood group
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Requirement / Hospital
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Channel
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Status
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Error
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">Time</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map((row) => (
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
                  <td className="px-3 py-2 text-[#1F2937]">
                    {row.blood_requests ? (
                      <Link
                        href={`/admin/requests/${row.blood_requests.id}`}
                        className="text-[#1F2937] underline"
                      >
                        {row.blood_requests.blood_group} —{' '}
                        {row.blood_requests.hospital_name}
                      </Link>
                    ) : (
                      <span className="text-gray-600">Test push</span>
                    )}
                  </td>
                  <td className="px-3 py-2 uppercase text-gray-700">
                    {row.channel}
                  </td>
                  <td className="px-3 py-2 font-medium text-[#1F2937]">
                    {formatStatus(row.status)}
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-700">
                    {row.error || '—'}
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-700">
                    {formatDateTime(row.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
