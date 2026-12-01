'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

export function AdminSignOutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleSignOut() {
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.push('/admin/login');
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={loading}
      className="min-h-[44px] cursor-pointer rounded-[4px] border border-gray-400 bg-white px-3 py-2 text-sm font-medium text-[#1F2937] hover:bg-gray-100 disabled:opacity-60"
    >
      {loading ? 'Signing out...' : 'Sign out'}
    </button>
  );
}
