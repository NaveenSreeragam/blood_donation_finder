'use client';

import { useMemo, useState } from 'react';

export interface UnifiedUserRow {
  id: string;
  name: string;
  userType: 'root' | 'admin' | 'pending_admin' | 'donor';
  roleLabel: string;
  campusName: string;
  phone: string;
  email: string | null;
  bloodGroup: string | null;
  statusLabel: string;
  createdAt: string;
}

interface RootUsersTableProps {
  users: UnifiedUserRow[];
}

type TabKey = 'ALL' | 'ADMIN' | 'DONOR' | 'PENDING' | 'ROOT';
type SortKey = 'newest' | 'name' | 'role' | 'campus';

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function RootUsersTable({ users }: RootUsersTableProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('ALL');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('newest');

  const counts = useMemo(
    () => ({
      ALL: users.length,
      ADMIN: users.filter((u) => u.userType === 'admin').length,
      DONOR: users.filter((u) => u.userType === 'donor').length,
      PENDING: users.filter((u) => u.userType === 'pending_admin').length,
      ROOT: users.filter((u) => u.userType === 'root').length,
    }),
    [users]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    return [...users]
      .filter((u) => {
        if (activeTab === 'ADMIN' && u.userType !== 'admin') return false;
        if (activeTab === 'DONOR' && u.userType !== 'donor') return false;
        if (activeTab === 'PENDING' && u.userType !== 'pending_admin')
          return false;
        if (activeTab === 'ROOT' && u.userType !== 'root') return false;

        if (q) {
          const hay = `${u.name} ${u.campusName} ${u.phone} ${u.email || ''} ${u.bloodGroup || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'role') return a.roleLabel.localeCompare(b.roleLabel);
        if (sortBy === 'campus')
          return a.campusName.localeCompare(b.campusName);
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      });
  }, [users, activeTab, search, sortBy]);

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'ALL', label: `All (${counts.ALL})` },
    { key: 'ADMIN', label: `Admins (${counts.ADMIN})` },
    { key: 'DONOR', label: `Donors (${counts.DONOR})` },
    { key: 'PENDING', label: `Pending Admins (${counts.PENDING})` },
    { key: 'ROOT', label: `Root (${counts.ROOT})` },
  ];

  return (
    <div className="space-y-4">
      {/* Sorting / role tabs */}
      <div
        role="tablist"
        aria-label="Filter users by role"
        className="flex flex-wrap gap-2"
      >
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={
              activeTab === tab.key
                ? 'min-h-[44px] cursor-pointer rounded-[4px] border border-[#B3261E] bg-[#B3261E] px-3 py-2 text-xs font-medium text-white'
                : 'min-h-[44px] cursor-pointer rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-[#1F2937] hover:bg-gray-100'
            }
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search + Sort controls */}
      <div className="grid grid-cols-1 gap-3 rounded-[4px] border border-gray-300 bg-white p-4 md:grid-cols-2">
        <div>
          <label
            htmlFor="root-user-search"
            className="block text-xs font-medium text-[#1F2937]"
          >
            Search by name, campus name, phone, or blood group
          </label>
          <input
            id="root-user-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Type to search..."
            className="mt-1 block min-h-[44px] w-full rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-sm text-[#1F2937]"
          />
        </div>

        <div>
          <label
            htmlFor="root-user-sort"
            className="block text-xs font-medium text-[#1F2937]"
          >
            Sort by
          </label>
          <select
            id="root-user-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="mt-1 block min-h-[44px] w-full rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-sm text-[#1F2937]"
          >
            <option value="newest">Newest first</option>
            <option value="name">Name (A–Z)</option>
            <option value="role">Role</option>
            <option value="campus">Campus name</option>
          </select>
        </div>
      </div>

      <p className="text-sm text-gray-700">
        Showing <strong>{filtered.length}</strong> user
        {filtered.length === 1 ? '' : 's'}.
      </p>

      {filtered.length === 0 ? (
        <div className="rounded-[4px] border border-gray-300 bg-white p-6 text-sm text-gray-700">
          No users match the selected tab or search query.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[4px] border border-gray-300 bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-gray-300 bg-gray-50">
                <th className="px-3 py-2 font-semibold text-[#1F2937]">Name</th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">Role</th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Campus name
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Contact
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Blood group
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Status
                </th>
                <th className="px-3 py-2 font-semibold text-[#1F2937]">
                  Joined
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr
                  key={`${u.userType}-${u.id}`}
                  className="border-b border-gray-200 align-top last:border-b-0"
                >
                  <td className="px-3 py-2 font-medium text-[#1F2937]">
                    {u.name}
                  </td>
                  <td className="px-3 py-2 font-medium text-[#1F2937]">
                    {u.roleLabel}
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-700">
                    {u.campusName}
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-700">
                    <div>
                      <a
                        href={`tel:${u.phone}`}
                        className="text-[#1F2937] underline"
                      >
                        {u.phone}
                      </a>
                    </div>
                    {u.email ? <div>{u.email}</div> : null}
                  </td>
                  <td className="px-3 py-2 font-bold text-[#1F2937]">
                    {u.bloodGroup || '—'}
                  </td>
                  <td className="px-3 py-2 text-xs text-[#1F2937]">
                    {u.statusLabel}
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-700">
                    {formatDate(u.createdAt)}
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
