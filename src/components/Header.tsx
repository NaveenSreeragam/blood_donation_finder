import Link from 'next/link';
import { COLLEGE_CONFIG } from '@/config/college';

export function Header() {
  return (
    <header className="border-b border-gray-300 bg-white">
      <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div>
          <Link
            href="/register"
            className="text-lg font-bold text-[#1F2937] no-underline hover:underline"
          >
            CampusBlood
          </Link>
          <p className="text-xs text-gray-600">{COLLEGE_CONFIG.collegeName}</p>
        </div>

        <nav aria-label="Main navigation" className="flex items-center gap-4">
          <Link
            href="/register"
            className="inline-flex min-h-[44px] items-center px-2 text-sm font-medium text-[#1F2937] underline-offset-4 hover:underline"
          >
            Donor registration
          </Link>
          <Link
            href="/admin/donors"
            className="inline-flex min-h-[44px] items-center px-2 text-sm font-medium text-[#1F2937] underline-offset-4 hover:underline"
          >
            Coordinator login
          </Link>
        </nav>
      </div>
    </header>
  );
}
