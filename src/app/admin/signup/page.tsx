'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import {
  CampusCombobox,
  type CampusOption,
} from '@/components/CampusCombobox';
import { normalizeIndianPhone } from '@/lib/donor-registration/validation';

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

export default function CoordinatorSignupPage() {
  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '';

  const [organizations, setOrganizations] = useState<CampusOption[]>([]);
  const [loadingOrgs, setLoadingOrgs] = useState(true);

  const [fullName, setFullName] = useState('');
  const [organizationId, setOrganizationId] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [website, setWebsite] = useState(''); // Honeypot

  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReady, setTurnstileReady] = useState(false);
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setLoadingOrgs(true);
    fetch('/api/organizations', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.organizations)) {
          setOrganizations(data.organizations);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingOrgs(false));
  }, []);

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
    setFieldErrors({});
    setFormError('');

    const normalizedPhone = normalizeIndianPhone(phone);
    setPhone(normalizedPhone);

    if (turnstileSiteKey && !turnstileToken) {
      setFormError('Please complete the verification check before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          organizationId,
          phone: normalizedPhone,
          email,
          password,
          website,
          turnstileToken,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        setFormError(data.error || 'Could not submit coordinator request.');
        if (turnstileWidgetIdRef.current && window.turnstile) {
          window.turnstile.reset(turnstileWidgetIdRef.current);
          setTurnstileToken('');
        }
        return;
      }

      setSubmitted(true);
    } catch {
      setFormError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    'mt-1 block w-full min-h-[44px] rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-sm text-[#1F2937]';

  if (submitted) {
    return (
      <div className="mx-auto max-w-md space-y-4 rounded-[4px] border border-gray-300 bg-white p-4">
        <h1 className="text-lg font-bold text-[#1F2937]">
          Approval request submitted
        </h1>
        <p className="text-sm text-gray-700">
          Your NSS coordinator account request has been sent to the Root
          administrator for approval. You will be able to access your campus
          dashboard once Root approves your account.
        </p>
        <Link
          href="/admin/login"
          className="inline-flex min-h-[44px] items-center rounded-[4px] border border-gray-400 bg-white px-4 py-2 text-sm font-medium text-[#1F2937] no-underline hover:bg-gray-100"
        >
          Back to coordinator login
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg space-y-4">
      {turnstileSiteKey ? (
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          strategy="afterInteractive"
          onLoad={() => setTurnstileReady(true)}
        />
      ) : null}

      <div>
        <h1 className="text-xl font-bold text-[#1F2937]">
          NSS Coordinator Sign Up
        </h1>
        <p className="mt-1 text-sm text-gray-700">
          Request a coordinator account for your college. All new coordinator
          accounts must be approved by the Root administrator before sign-in
          access is enabled.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4 rounded-[4px] border border-gray-300 bg-white p-4"
      >
        {formError ? (
          <p
            role="alert"
            className="rounded-[4px] border border-[#B3261E] bg-white p-3 text-sm text-[#B3261E]"
          >
            {formError}
          </p>
        ) : null}

        {/* Hidden honeypot */}
        <div className="sr-only" aria-hidden="true">
          <label htmlFor="website">Leave empty</label>
          <input
            id="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>

        <div>
          <label
            htmlFor="fullName"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Full name *
          </label>
          <input
            id="fullName"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className={inputClass}
          />
          {fieldErrors.fullName ? (
            <p className="mt-1 text-xs text-[#B3261E]">
              {fieldErrors.fullName}
            </p>
          ) : null}
        </div>

        <CampusCombobox
          options={organizations}
          loading={loadingOrgs}
          selectedId={organizationId}
          onSelect={(opt) => setOrganizationId(opt ? opt.id : '')}
          error={fieldErrors.campusName}
        />

        <div>
          <label
            htmlFor="phone"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Mobile number (10-digit Indian) *
          </label>
          <input
            id="phone"
            type="tel"
            inputMode="tel"
            required
            placeholder="9876543210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            onBlur={() => setPhone(normalizeIndianPhone(phone))}
            className={inputClass}
          />
          {fieldErrors.phone ? (
            <p className="mt-1 text-xs text-[#B3261E]">{fieldErrors.phone}</p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="email"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Email *
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
          {fieldErrors.email ? (
            <p className="mt-1 text-xs text-[#B3261E]">{fieldErrors.email}</p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="password"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Password (minimum 8 characters) *
          </label>
          <input
            id="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
          {fieldErrors.password ? (
            <p className="mt-1 text-xs text-[#B3261E]">
              {fieldErrors.password}
            </p>
          ) : null}
        </div>

        {turnstileSiteKey ? (
          <div className="pt-1">
            <div ref={turnstileContainerRef} />
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] cursor-pointer rounded-[4px] bg-[#B3261E] px-5 py-2 text-sm font-medium text-white hover:bg-[#8F1D17] disabled:opacity-60"
          >
            {submitting ? 'Submitting...' : 'Request coordinator account'}
          </button>

          <Link
            href="/admin/login"
            className="inline-flex min-h-[44px] items-center px-2 text-sm font-medium text-[#1F2937] underline"
          >
            Already approved? Sign in
          </Link>
        </div>
      </form>
    </div>
  );
}
