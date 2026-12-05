'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { TurnstileWidget } from '@/components/TurnstileWidget';
import { normalizeIndianPhone } from '@/lib/donor-registration/validation';

const STORAGE_KEY = 'campusblood_donor_auth';

export default function DonorLoginPage() {
  const router = useRouter();
  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '';

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    const normalizedPhone = normalizeIndianPhone(phone);
    setPhone(normalizedPhone);

    if (turnstileSiteKey && !turnstileToken) {
      setError('Please complete the verification check before signing in.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/donors/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: normalizedPhone,
          password,
          turnstileToken,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not sign in. Please try again.');
        setTurnstileReset((n) => n + 1);
        return;
      }

      const authRecord = {
        donorId: data.donorId,
        editKey: data.editKey,
        fullName: data.donor?.fullName,
        bloodGroup: data.donor?.bloodGroup,
        campusName: data.donor?.campusName,
        isAvailable: Boolean(data.donor?.isAvailable),
        lastDonationDate: data.donor?.lastDonationDate || null,
        pushEnabled: Boolean(data.donor?.pushEnabled),
      };

      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(authRecord));
      window.dispatchEvent(new Event('campusblood-auth-changed'));
      router.push('/register');
      router.refresh();
    } catch {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div>
        <h1 className="text-xl font-bold text-[#1F2937]">Donor Login</h1>
        <p className="mt-1 text-sm text-gray-700">
          Sign in with your registered mobile number and password to open your
          Donor Dashboard and enable push alerts on this phone.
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
            htmlFor="donor-login-phone"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Mobile number (10-digit Indian) *
          </label>
          <input
            id="donor-login-phone"
            type="tel"
            inputMode="tel"
            required
            autoComplete="tel"
            placeholder="9876543210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            onBlur={() => setPhone(normalizeIndianPhone(phone))}
            className="mt-1 block min-h-[44px] w-full rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-sm text-[#1F2937]"
          />
        </div>

        <div>
          <label
            htmlFor="donor-login-password"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Password *
          </label>
          <input
            id="donor-login-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 block min-h-[44px] w-full rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-sm text-[#1F2937]"
          />
        </div>

        <TurnstileWidget
          siteKey={turnstileSiteKey}
          onToken={setTurnstileToken}
          resetCounter={turnstileReset}
        />

        <button
          type="submit"
          disabled={loading}
          className="min-h-[44px] w-full cursor-pointer rounded-[4px] bg-[#B3261E] px-4 py-2 text-sm font-medium text-white hover:bg-[#8F1D17] disabled:opacity-60"
        >
          {loading ? 'Signing in...' : 'Sign in'}
        </button>

        <p className="border-t border-gray-200 pt-3 text-center text-sm text-gray-700">
          Not registered yet?{' '}
          <Link
            href="/register"
            className="font-medium text-[#1F2937] underline"
          >
            Register as a donor
          </Link>
        </p>
      </form>
    </div>
  );
}
