'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { COLLEGE_CONFIG } from '@/config/college';

const STORAGE_KEY = 'campusblood_donor_auth';

function hasDonorRegistration(): boolean {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { donorId?: string; editKey?: string };
    return Boolean(parsed.donorId && parsed.editKey);
  } catch {
    return false;
  }
}

export function Header() {
  const [isRegisteredDonor, setIsRegisteredDonor] = useState(false);

  useEffect(() => {
    const sync = () => setIsRegisteredDonor(hasDonorRegistration());
    sync();
    window.addEventListener('campusblood-auth-changed', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('campusblood-auth-changed', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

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

        <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-3">
          <Link
            href="/register"
            className="inline-flex min-h-[44px] items-center px-2 text-sm font-medium text-[#1F2937] underline-offset-4 hover:underline"
          >
            {isRegisteredDonor ? 'My dashboard' : 'Donor registration'}
          </Link>
          <Link
            href="/requests"
            className="inline-flex min-h-[44px] items-center px-2 text-sm font-medium text-[#1F2937] underline-offset-4 hover:underline"
          >
            Active requirements
          </Link>
          <Link
            href="/admin/dashboard"
            className="inline-flex min-h-[44px] items-center px-2 text-sm font-medium text-[#1F2937] underline-offset-4 hover:underline"
          >
            Coordinator
          </Link>
        </nav>
      </div>
    </header>
  );
}
