'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AdminSignOutButton } from '@/components/AdminSignOutButton';

interface RootNavProps {
  rootName: string;
}

const LINKS = [
  { href: '/root', label: 'Approvals' },
  { href: '/root/users', label: 'All Users' },
  { href: '/root/requests', label: 'Requirements & Notifications' },
  { href: '/admin/dashboard', label: 'Coordinator View' },
];

export function RootNav({ rootName }: RootNavProps) {
  const pathname = usePathname();

  return (
    <div className="space-y-3 border-b border-gray-300 pb-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-[#B3261E]">
            Root Control Panel
          </p>
          <p className="text-sm font-medium text-[#1F2937]">
            Signed in as {rootName} (Root)
          </p>
        </div>
        <AdminSignOutButton />
      </div>

      <nav aria-label="Root sections" className="flex flex-wrap gap-2">
        {LINKS.map((link) => {
          const active =
            link.href === '/root'
              ? pathname === '/root'
              : pathname === link.href || pathname.startsWith(`${link.href}/`);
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
