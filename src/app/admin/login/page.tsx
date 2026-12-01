'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        setError('Invalid email or password.');
        return;
      }

      router.push('/admin/dashboard');
      router.refresh();
    } catch {
      setError('Could not sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div>
        <h1 className="text-xl font-bold text-[#1F2937]">
          NSS Coordinator Login
        </h1>
        <p className="mt-1 text-sm text-gray-700">
          Sign in with your coordinator email and password. Admin accounts are
          created by the NSS administrator.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-[4px] border border-gray-300 bg-white p-4"
      >
        {error ? (
          <p
            role="alert"
            className="rounded-[4px] border border-[#B3261E] bg-white p-3 text-sm text-[#B3261E]"
          >
            {error}
          </p>
        ) : null}

        <div>
          <label
            htmlFor="email"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 block min-h-[44px] w-full rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-sm text-[#1F2937]"
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Password
          </label>
          <input
            id="password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 block min-h-[44px] w-full rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-sm text-[#1F2937]"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="min-h-[44px] w-full cursor-pointer rounded-[4px] bg-[#B3261E] px-4 py-2 text-sm font-medium text-white hover:bg-[#8F1D17] disabled:opacity-60"
        >
          {loading ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
