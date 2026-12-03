'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Script from 'next/script';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          callback: (token: string) => void;
          'expired-callback': () => void;
          'error-callback': () => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
    };
  }
}

export default function AdminLoginPage() {
  const router = useRouter();
  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReady, setTurnstileReady] = useState(false);
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (
      !turnstileSiteKey ||
      !turnstileReady ||
      !turnstileContainerRef.current ||
      !window.turnstile ||
      turnstileWidgetIdRef.current
    ) {
      return;
    }

    turnstileWidgetIdRef.current = window.turnstile.render(
      turnstileContainerRef.current,
      {
        sitekey: turnstileSiteKey,
        callback: (token: string) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(''),
        'error-callback': () => setTurnstileToken(''),
      }
    );
  }, [turnstileSiteKey, turnstileReady]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (turnstileSiteKey && !turnstileToken) {
      setError('Please complete the verification check before signing in.');
      return;
    }

    setLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
        options: turnstileSiteKey ? { captchaToken: turnstileToken } : undefined,
      });

      if (signInError) {
        setError('Invalid email or password.');
        if (turnstileWidgetIdRef.current && window.turnstile) {
          window.turnstile.reset(turnstileWidgetIdRef.current);
          setTurnstileToken('');
        }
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
      {turnstileSiteKey ? (
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          strategy="afterInteractive"
          onLoad={() => setTurnstileReady(true)}
        />
      ) : null}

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

        {turnstileSiteKey ? (
          <div className="pt-1">
            <div ref={turnstileContainerRef} />
          </div>
        ) : null}

        <button
          type="submit"
          disabled={loading}
          className="min-h-[44px] w-full cursor-pointer rounded-[4px] bg-[#B3261E] px-4 py-2 text-sm font-medium text-white hover:bg-[#8F1D17] disabled:opacity-60"
        >
          {loading ? 'Signing in...' : 'Sign in'}
        </button>

        <p className="border-t border-gray-200 pt-3 text-center text-sm text-gray-700">
          New NSS coordinator?{' '}
          <Link href="/admin/signup" className="font-medium text-[#1F2937] underline">
            Request an account
          </Link>
        </p>
      </form>
    </div>
  );
}
