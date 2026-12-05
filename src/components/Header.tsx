'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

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
        <Link
          href="/register"
          className="inline-flex min-h-[44px] items-center no-underline"
          aria-label="JEEVA-B - Joint Effort for Emergency Voluntary Assistance"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="JEEVA-B"
            className="h-9 w-auto object-contain"
          />
        </Link>

        <nav
          aria-label="Main navigation"
          className="flex flex-wrap items-center gap-3"
        >
          <Link
            href="/register"
            className="inline-flex min-h-[44px] items-center px-2 text-sm font-medium text-[#1F2937] underline-offset-4 hover:underline"
          >
            {isRegisteredDonor ? 'My dashboard' : 'Donor registration'}
          </Link>
          {!isRegisteredDonor ? (
            <Link
              href="/donor/login"
              className="inline-flex min-h-[44px] items-center px-2 text-sm font-medium text-[#1F2937] underline-offset-4 hover:underline"
            >
              Donor login
            </Link>
          ) : null}
          <Link
            href="/requests"
            className="inline-flex min-h-[44px] items-center px-2 text-sm font-medium text-[#1F2937] underline-offset-4 hover:underline"
          >
            Active requirements
          </Link>
        </nav>
      </div>
    </header>
  );
}
