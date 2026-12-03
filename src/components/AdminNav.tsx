'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AdminSignOutButton } from '@/components/AdminSignOutButton';

interface AdminNavProps {
  coordinatorName: string;
  isRoot?: boolean;
}

const LINKS = [
  { href: '/admin/dashboard', label: 'Dashboard' },
  { href: '/admin/requests', label: 'Requirements' },
  { href: '/admin/donors', label: 'Donors' },
  { href: '/admin/notifications', label: 'Notifications' },
];

export function AdminNav({ coordinatorName, isRoot = false }: AdminNavProps) {
  const pathname = usePathname();

  const navLinks = isRoot
    ? [...LINKS, { href: '/root', label: 'Root Panel' }]
    : LINKS;

  return (
    <div className="space-y-3 border-b border-gray-300 pb-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-gray-600">
            NSS Coordinator Portal
          </p>
          <p className="text-sm font-medium text-[#1F2937]">
            Signed in as {coordinatorName}
          </p>
        </div>
        <AdminSignOutButton />
      </div>

      <nav aria-label="Admin sections" className="flex flex-wrap gap-2">
        {navLinks.map((link) => {
          const active =
            pathname === link.href || pathname.startsWith(`${link.href}/`);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={
                active
                  ? 'inline-flex min-h-[44px] items-center rounded-[4px] border border-[#1F2937] bg-[#1F2937] px-3 py-2 text-sm font-medium text-white no-underline'
                  : 'inline-flex min-h-[44px] items-center rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-[#1F2937] no-underline hover:bg-gray-100'
              }
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
