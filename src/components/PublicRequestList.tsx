'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { BLOOD_GROUPS } from '@/config/college';
import {
  URGENCY_OPTIONS,
  formatUrgencyLabel,
} from '@/lib/requests/validation';
import type { BloodRequest, RequestUrgency } from '@/lib/types/database';

interface PublicRequestListProps {
  initialRequests: BloodRequest[];
}

const URGENCY_RANK: Record<RequestUrgency, number> = {
  critical: 0,
  within_24h: 1,
  planned: 2,
};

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

export function PublicRequestList({ initialRequests }: PublicRequestListProps) {
  const [search, setSearch] = useState('');
  const [bloodGroupFilter, setBloodGroupFilter] = useState('ALL');
  const [urgencyFilter, setUrgencyFilter] = useState('ALL');

  const filteredRequests = useMemo(() => {
    const query = search.trim().toLowerCase();

    return [...initialRequests]
      .filter((req) => {
        if (
          bloodGroupFilter !== 'ALL' &&
          req.blood_group !== bloodGroupFilter
        ) {
          return false;
        }
        if (urgencyFilter !== 'ALL' && req.urgency !== urgencyFilter) {
          return false;
        }
        if (query) {
          const matchHospital = req.hospital_name.toLowerCase().includes(query);
          const matchLocation = req.location.toLowerCase().includes(query);
          if (!matchHospital && !matchLocation) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const rankDiff = URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency];
        if (rankDiff !== 0) return rankDiff;
        return (
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      });
  }, [initialRequests, search, bloodGroupFilter, urgencyFilter]);

  const inputClass =
    'mt-1 block w-full min-h-[44px] rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-sm text-[#1F2937]';

  return (
    <div className="space-y-4">
      {/* Search & filters */}
      <div className="grid grid-cols-1 gap-3 rounded-[4px] border border-gray-300 bg-white p-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <label
            htmlFor="public-search"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Search hospital or location
          </label>
          <input
            id="public-search"
            type="search"
            placeholder="e.g. Medical College, Thrissur, Kochi..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label
            htmlFor="public-blood-group"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Blood group
          </label>
          <select
            id="public-blood-group"
            value={bloodGroupFilter}
            onChange={(e) => setBloodGroupFilter(e.target.value)}
            className={inputClass}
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
            htmlFor="public-urgency"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Urgency
          </label>
          <select
            id="public-urgency"
            value={urgencyFilter}
            onChange={(e) => setUrgencyFilter(e.target.value)}
            className={inputClass}
          >
            <option value="ALL">All urgencies</option>
            {URGENCY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="text-sm text-gray-700">
        Showing <strong>{filteredRequests.length}</strong> of{' '}
        <strong>{initialRequests.length}</strong> active requirement
        {initialRequests.length === 1 ? '' : 's'}.
      </p>

      {filteredRequests.length === 0 ? (
        <div className="rounded-[4px] border border-gray-300 bg-white p-6 text-sm text-gray-700">
          {initialRequests.length === 0
            ? 'There are no active blood requirements right now.'
            : 'No active requirements match your search or filters.'}
        </div>
      ) : (
        <ul className="divide-y divide-gray-300 rounded-[4px] border border-gray-300 bg-white">
          {filteredRequests.map((req) => {
            const remaining = Math.max(0, req.units_needed - req.units_fulfilled);

            return (
              <li key={req.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-[#1F2937]">
                        {req.blood_group}
                      </span>
                      <span
                        className={
                          req.urgency === 'critical'
                            ? 'rounded-[4px] border border-[#B3261E] px-2 py-0.5 text-xs font-bold text-[#B3261E]'
                            : 'rounded-[4px] border border-gray-400 px-2 py-0.5 text-xs font-medium text-[#1F2937]'
                        }
                      >
                        {formatUrgencyLabel(req.urgency)}
                      </span>
                      <span className="text-sm font-medium text-[#1F2937]">
                        {remaining} unit{remaining === 1 ? '' : 's'} remaining
                      </span>
                    </div>

                    <p className="text-sm font-medium text-[#1F2937]">
                      {req.hospital_name}
                    </p>
                    <p className="text-xs text-gray-600">
                      Location: {req.location} · Valid until:{' '}
                      {formatDateTime(req.expires_at)}
                    </p>
                    <p className="text-xs text-gray-600">
                      Coordinator: {req.contact_name} ({req.contact_phone})
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`tel:${req.contact_phone}`}
                      className="inline-flex min-h-[44px] items-center rounded-[4px] border border-gray-400 bg-white px-3 py-2 text-sm font-medium text-[#1F2937] no-underline hover:bg-gray-100"
                    >
                      Call coordinator
                    </a>
                    <Link
                      href={`/requests/${req.id}`}
                      className="inline-flex min-h-[44px] items-center rounded-[4px] bg-[#B3261E] px-4 py-2 text-sm font-medium text-white no-underline hover:bg-[#8F1D17]"
                    >
                      View details
                    </Link>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
