'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

const STORAGE_KEY = 'campusblood_donor_auth';

interface StoredDonorAuth {
  donorId: string;
  editKey: string;
  fullName?: string;
}

interface DonorResponseActionsProps {
  requestId: string;
}

export function DonorResponseActions({ requestId }: DonorResponseActionsProps) {
  const [auth, setAuth] = useState<StoredDonorAuth | null>(null);
  const [checked, setChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [recordedStatus, setRecordedStatus] = useState<
    'can_donate' | 'cannot_donate' | null
  >(null);
  const [error, setError] = useState('');
  const seenSentRef = useRef(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredDonorAuth;
        if (parsed.donorId && parsed.editKey) {
          setAuth(parsed);
        }
      }
    } catch {
      // Ignore invalid localStorage
    } finally {
      setChecked(true);
    }
  }, []);

  // Automatically record 'seen' when a registered donor opens the request page
  useEffect(() => {
    if (!auth || seenSentRef.current) return;
    seenSentRef.current = true;

    fetch(`/api/requests/${requestId}/seen`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        donorId: auth.donorId,
        editKey: auth.editKey,
      }),
    }).catch(() => {
      // Non-blocking: ignore transient network errors on seen ping
    });
  }, [auth, requestId]);

  async function handleRespond(status: 'can_donate' | 'cannot_donate') {
    if (!auth) return;
    setSubmitting(true);
    setError('');

    try {
      const res = await fetch(`/api/requests/${requestId}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          donorId: auth.donorId,
          editKey: auth.editKey,
          status,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not record your response.');
        return;
      }
      setRecordedStatus(status);
    } catch {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!checked) {
    return <p className="text-sm text-gray-600">Loading response options...</p>;
  }

  if (!auth) {
    return (
      <div className="rounded-[4px] border border-gray-300 bg-gray-50 p-4 text-sm text-gray-700">
        <p className="font-medium text-[#1F2937]">
          Not registered on this device
        </p>
        <p className="mt-1">
          To respond directly in the app, open this link on the device where you
          registered as a donor, or call the coordinator above.
        </p>
        <Link
          href="/register"
          className="mt-3 inline-flex min-h-[44px] items-center rounded-[4px] border border-gray-400 bg-white px-4 py-2 text-sm font-medium text-[#1F2937] no-underline hover:bg-gray-100"
        >
          Register as a donor
        </Link>
      </div>
    );
  }

  return (
    <section
      aria-labelledby="donor-response-heading"
      className="space-y-3 rounded-[4px] border border-gray-300 bg-white p-4"
    >
      <h2
        id="donor-response-heading"
        className="text-base font-bold text-[#1F2937]"
      >
        Your response
      </h2>

      {error ? (
        <p
          role="alert"
          className="rounded-[4px] border border-[#B3261E] bg-white p-3 text-sm text-[#B3261E]"
        >
          {error}
        </p>
      ) : null}

      {recordedStatus ? (
        <div
          role="status"
          className="rounded-[4px] border border-gray-400 bg-gray-50 p-3 text-sm text-[#1F2937]"
        >
          {recordedStatus === 'can_donate' ? (
            <p>
              <strong>Response recorded: I can donate.</strong> The NSS
              coordinator can now see your response and contact you. You can
              also call the coordinator directly above.
            </p>
          ) : (
            <p>
              <strong>Response recorded: Can&apos;t donate.</strong> Thank you
              for letting the coordinator know.
            </p>
          )}
        </div>
      ) : (
        <p className="text-sm text-gray-700">
          Let the NSS coordinator know if you can donate for this requirement.
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          disabled={submitting}
          onClick={() => handleRespond('can_donate')}
          className="min-h-[44px] flex-1 cursor-pointer rounded-[4px] bg-[#B3261E] px-5 py-2 text-sm font-medium text-white hover:bg-[#8F1D17] disabled:opacity-60"
        >
          {submitting ? 'Saving...' : 'I can donate'}
        </button>

        <button
          type="button"
          disabled={submitting}
          onClick={() => handleRespond('cannot_donate')}
          className="min-h-[44px] flex-1 cursor-pointer rounded-[4px] border border-gray-400 bg-white px-5 py-2 text-sm font-medium text-[#1F2937] hover:bg-gray-100 disabled:opacity-60"
        >
          {submitting ? 'Saving...' : "Can't donate"}
        </button>
      </div>
    </section>
  );
}
