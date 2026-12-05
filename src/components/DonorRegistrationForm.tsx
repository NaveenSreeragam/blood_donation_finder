'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BLOOD_GROUPS,
  CLASS_OPTIONS,
  COLLEGE_CONFIG,
  DIVISION_OPTIONS,
  SEMESTER_OPTIONS,
  YEAR_OPTIONS,
} from '@/config/college';
import {
  normalizeIndianPhone,
  type DonorValidationErrors,
} from '@/lib/donor-registration/validation';
import { formatUrgencyLabel } from '@/lib/requests/validation';
import {
  CampusCombobox,
  type CampusOption,
} from '@/components/CampusCombobox';
import { EligibilityCheck } from '@/components/EligibilityCheck';
import { TurnstileWidget } from '@/components/TurnstileWidget';
import type { RequestUrgency } from '@/lib/types/database';
import { requestPushTokenFromBrowser } from '@/lib/push/fcm-client';

const STORAGE_KEY = 'campusblood_donor_auth';

interface StoredDonorAuth {
  donorId: string;
  editKey: string;
  fullName?: string;
  bloodGroup?: string;
  campusName?: string;
  isAvailable: boolean;
  lastDonationDate: string | null;
  pushEnabled?: boolean;
}

function getEligibilityInfo(
  lastDonationDate: string | null,
  eligibilityDays: number
): { eligible: boolean; label: string } {
  if (!lastDonationDate) {
    return { eligible: true, label: 'Eligible to donate' };
  }
  const last = new Date(`${lastDonationDate}T00:00:00Z`);
  if (Number.isNaN(last.getTime())) {
    return { eligible: true, label: 'Eligible to donate' };
  }
  const nextDate = new Date(last);
  nextDate.setUTCDate(nextDate.getUTCDate() + eligibilityDays);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  if (nextDate <= today) {
    return { eligible: true, label: 'Eligible to donate' };
  }

  return {
    eligible: false,
    label: `Eligible after ${nextDate.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })}`,
  };
}

export function DonorRegistrationForm() {
  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '';

  // Pre-registration eligibility check state
  const [eligibilityPassed, setEligibilityPassed] = useState(false);

  // Organizations (143 Kerala colleges) loaded from public.organizations
  const [organizations, setOrganizations] = useState<CampusOption[]>([]);
  const [loadingOrgs, setLoadingOrgs] = useState(true);

  // Form fields
  const [fullName, setFullName] = useState('');
  const [organizationId, setOrganizationId] = useState('');
  const [campusName, setCampusName] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [className, setClassName] = useState('');
  const [division, setDivision] = useState('');
  const [year, setYear] = useState('');
  const [semester, setSemester] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [neverDonated, setNeverDonated] = useState(false);
  const [lastDonationDate, setLastDonationDate] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [eligibilityConfirmed, setEligibilityConfirmed] = useState(false);
  const [website, setWebsite] = useState(''); // Honeypot

  // Turnstile state
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<DonorValidationErrors>({});
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Same-device saved donor state
  const [savedAuth, setSavedAuth] = useState<StoredDonorAuth | null>(null);
  const [selfAvailable, setSelfAvailable] = useState(true);
  const [selfLastDonation, setSelfLastDonation] = useState('');
  const [selfSaving, setSelfSaving] = useState(false);
  const [selfMessage, setSelfMessage] = useState('');
  const [selfError, setSelfError] = useState('');

  // Push notification registration state (Phase 2)
  const [pushLoading, setPushLoading] = useState(false);
  const [pushMessage, setPushMessage] = useState('');
  const [pushError, setPushError] = useState('');

  // Device linking state (for donors who registered on a laptop and want alerts on their phone)
  const [isDesktopDevice, setIsDesktopDevice] = useState(false);
  const [copyLinkMessage, setCopyLinkMessage] = useState('');
  const [showManualLink, setShowManualLink] = useState(false);
  const [manualLinkInput, setManualLinkInput] = useState('');
  const [linkingDevice, setLinkingDevice] = useState(false);
  const [linkError, setLinkError] = useState('');

  // Active requirements shown on Donor Dashboard (Phase 4)
  const [activeRequests, setActiveRequests] = useState<
    Array<{
      id: string;
      blood_group: string;
      units_needed: number;
      units_fulfilled: number;
      hospital_name: string;
      location: string;
      urgency: RequestUrgency;
      expires_at: string;
    }>
  >([]);
  const [loadingRequests, setLoadingRequests] = useState(false);

  useEffect(() => {
    setLoadingOrgs(true);
    fetch('/api/organizations', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.organizations)) {
          setOrganizations(data.organizations);
        }
      })
      .catch(() => {
        // Keep empty list; user will see fallback message
      })
      .finally(() => setLoadingOrgs(false));
  }, []);

  useEffect(() => {
    if (!savedAuth) return;
    setLoadingRequests(true);
    fetch('/api/requests/active', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.requests)) {
          setActiveRequests(data.requests);
        }
      })
      .catch(() => {
        // Ignore transient network error
      })
      .finally(() => setLoadingRequests(false));
  }, [savedAuth]);

  async function linkWithCredentials(
    donorIdToLink: string,
    editKeyToLink: string
  ) {
    setLinkingDevice(true);
    setLinkError('');
    try {
      const res = await fetch('/api/donors/self', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          donorId: donorIdToLink.trim(),
          editKey: editKeyToLink.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.donor) {
        setLinkError(
          data?.error ||
            'Could not link this device. Check that the link or key is complete and valid.'
        );
        return;
      }

      const linked: StoredDonorAuth = {
        donorId: donorIdToLink.trim(),
        editKey: editKeyToLink.trim(),
        fullName: data.donor.full_name,
        bloodGroup: data.donor.blood_group,
        campusName: data.donor.campus_name,
        isAvailable: Boolean(data.donor.is_available),
        lastDonationDate: data.donor.last_donation_date || null,
        pushEnabled: Boolean(data.donor.notifications_enabled),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(linked));
      window.dispatchEvent(new Event('campusblood-auth-changed'));
      setSavedAuth(linked);
      setSelfAvailable(linked.isAvailable);
      setSelfLastDonation(linked.lastDonationDate || '');
      setShowManualLink(false);
      setManualLinkInput('');
      setSuccessMessage(
        'This device is now linked to your donor profile. Tap "Enable push alerts" below so this phone receives blood requirement notifications.'
      );
    } catch {
      setLinkError('Network error while linking this device.');
    } finally {
      setLinkingDevice(false);
    }
  }

  function parseLinkString(
    raw: string
  ): { donorId: string; editKey: string } | null {
    const trimmed = raw.trim();
    const hashPart = trimmed.includes('#link=')
      ? trimmed.split('#link=')[1]
      : trimmed;
    const parts = hashPart.split(':');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    return { donorId: parts[0].trim(), editKey: parts[1].trim() };
  }

  async function handleCopyPhoneLink() {
    if (!savedAuth) return;
    const url = `${window.location.origin}/register#link=${savedAuth.donorId}:${savedAuth.editKey}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopyLinkMessage(
        'Phone link copied. Send it to yourself (e.g. WhatsApp) and open it on your phone, then tap "Enable push alerts".'
      );
    } catch {
      setCopyLinkMessage(`Copy this private link manually: ${url}`);
    }
  }

  useEffect(() => {
    const ua = window.navigator.userAgent || '';
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    setIsDesktopDevice(!isMobile);

    // Support auto-linking via /register#link=<donorId>:<editKey>
    const hash = window.location.hash || '';
    if (hash.startsWith('#link=')) {
      const parsedLink = parseLinkString(hash);
      // Clear hash immediately so the key is not left in the address bar
      window.history.replaceState(null, '', window.location.pathname);
      if (parsedLink) {
        linkWithCredentials(parsedLink.donorId, parsedLink.editKey);
        return;
      }
    }

    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredDonorAuth;
        if (parsed.donorId && parsed.editKey) {
          setSavedAuth(parsed);
          setSelfAvailable(parsed.isAvailable);
          setSelfLastDonation(parsed.lastDonationDate || '');

          // Sync live status from Supabase so dashboard never shows stale localStorage data
          fetch('/api/donors/self', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              donorId: parsed.donorId,
              editKey: parsed.editKey,
            }),
          })
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
              if (!data?.donor) return;
              const synced: StoredDonorAuth = {
                ...parsed,
                fullName: data.donor.full_name,
                bloodGroup: data.donor.blood_group,
                campusName: data.donor.campus_name,
                isAvailable: Boolean(data.donor.is_available),
                lastDonationDate: data.donor.last_donation_date || null,
                pushEnabled: Boolean(data.donor.notifications_enabled),
              };
              window.localStorage.setItem(STORAGE_KEY, JSON.stringify(synced));
              setSavedAuth(synced);
              setSelfAvailable(synced.isAvailable);
              setSelfLastDonation(synced.lastDonationDate || '');
            })
            .catch(() => {
              // Keep cached localStorage view if offline
            });
        }
      }
    } catch {
      // Ignore corrupt localStorage
    }
  }, []);

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setFormError('');
    setSuccessMessage('');

    const normalizedPhone = normalizeIndianPhone(phone);
    setPhone(normalizedPhone);

    setSubmitting(true);
    try {
      const res = await fetch('/api/donors/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          organizationId,
          campusName,
          bloodGroup,
          className,
          division,
          year,
          semester,
          phone: normalizedPhone,
          password,
          lastDonationDate: neverDonated ? null : lastDonationDate || null,
          isAvailable,
          consentAccepted,
          eligibilityConfirmed,
          website,
          turnstileToken,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.fieldErrors) {
          setFieldErrors(data.fieldErrors);
        }
        setFormError(data.error || 'Could not complete registration.');
        setTurnstileReset((n) => n + 1);
        return;
      }

      const authRecord: StoredDonorAuth = {
        donorId: data.donorId,
        editKey: data.editKey,
        fullName: fullName.trim(),
        bloodGroup,
        campusName,
        isAvailable,
        lastDonationDate: neverDonated ? null : lastDonationDate || null,
      };

      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(authRecord));
      window.dispatchEvent(new Event('campusblood-auth-changed'));
      setSavedAuth(authRecord);
      setSelfAvailable(authRecord.isAvailable);
      setSelfLastDonation(authRecord.lastDonationDate || '');
      setSuccessMessage(
        'Registration complete. Your donor dashboard is now active on this device.'
      );
    } catch {
      setFormError('Network error. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSelfUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!savedAuth) return;

    setSelfSaving(true);
    setSelfMessage('');
    setSelfError('');

    try {
      const res = await fetch('/api/donors/self', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          donorId: savedAuth.donorId,
          editKey: savedAuth.editKey,
          isAvailable: selfAvailable,
          lastDonationDate: selfLastDonation || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setSelfError(data.error || 'Could not update your status.');
        return;
      }

      const updated: StoredDonorAuth = {
        ...savedAuth,
        isAvailable: selfAvailable,
        lastDonationDate: selfLastDonation || null,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      setSavedAuth(updated);
      setSelfMessage('Your availability and last donation date were updated.');
    } catch {
      setSelfError('Network error. Please try again.');
    } finally {
      setSelfSaving(false);
    }
  }

  async function handleStopNotifications() {
    if (!savedAuth) return;
    const confirmed = window.confirm(
      'Stop blood donation notifications on this device?'
    );
    if (!confirmed) return;

    setSelfSaving(true);
    setSelfMessage('');
    setSelfError('');

    try {
      const res = await fetch('/api/donors/self', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          donorId: savedAuth.donorId,
          editKey: savedAuth.editKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSelfError(data.error || 'Could not stop notifications.');
        return;
      }
      const updated: StoredDonorAuth = {
        ...savedAuth,
        pushEnabled: false,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      setSavedAuth(updated);
      setPushMessage('');
      setSelfMessage('Notifications have been disabled for your record.');
    } catch {
      setSelfError('Network error. Please try again.');
    } finally {
      setSelfSaving(false);
    }
  }

  async function handleEnablePushNotifications() {
    if (!savedAuth) return;
    setPushLoading(true);
    setPushMessage('');
    setPushError('');

    try {
      const result = await requestPushTokenFromBrowser();
      if (!result.ok || !result.token) {
        setPushError(
          result.error || 'Could not enable push notifications on this device.'
        );
        return;
      }

      const res = await fetch('/api/donors/device-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          donorId: savedAuth.donorId,
          editKey: savedAuth.editKey,
          token: result.token,
          platform: result.platform || 'web',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setPushError(data.error || 'Could not save push token on the server.');
        return;
      }

      const updated: StoredDonorAuth = {
        ...savedAuth,
        pushEnabled: true,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      setSavedAuth(updated);
      setPushMessage(
        'Push notifications are enabled on this device. Your coordinator can now send you a test alert.'
      );
    } catch {
      setPushError('Network error while saving push notification token.');
    } finally {
      setPushLoading(false);
    }
  }

  const inputClass =
    'mt-1 block w-full min-h-[44px] rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-sm text-[#1F2937]';

  const eligibilityInfo = savedAuth
    ? getEligibilityInfo(
        savedAuth.lastDonationDate,
        COLLEGE_CONFIG.eligibilityDays
      )
    : null;

  function handleDonorSignOut() {
    window.localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new Event('campusblood-auth-changed'));
    setSavedAuth(null);
    setSuccessMessage('');
    setSelfMessage('');
    setSelfError('');
    setPushMessage('');
    setPushError('');
  }

  return (
    <div className="space-y-6">
      {savedAuth ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-[#1F2937]">
                Donor Dashboard
              </h1>
              <p className="mt-1 text-sm text-gray-700">
                {savedAuth.fullName
                  ? `Registered as ${savedAuth.fullName}`
                  : 'You are registered as a blood donor on this device.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleDonorSignOut}
              className="min-h-[44px] cursor-pointer rounded-[4px] border border-gray-400 bg-white px-3 py-2 text-sm font-medium text-[#1F2937] hover:bg-gray-100"
            >
              Sign out
            </button>
          </div>

          {/* Plain summary of donor status */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-[4px] border border-gray-300 bg-white p-4 text-sm">
              <p className="text-xs font-medium text-gray-600">Donor profile</p>
              <p className="mt-1 font-bold text-[#1F2937]">
                {savedAuth.bloodGroup
                  ? `Blood group: ${savedAuth.bloodGroup}`
                  : 'Registered donor'}
              </p>
              {savedAuth.campusName ? (
                <p className="mt-1 text-xs text-gray-600">
                  Campus name: {savedAuth.campusName}
                </p>
              ) : null}
            </div>

            <div className="rounded-[4px] border border-gray-300 bg-white p-4 text-sm">
              <p className="text-xs font-medium text-gray-600">
                Donation status
              </p>
              <p className="mt-1 font-bold text-[#1F2937]">
                {savedAuth.isAvailable ? 'Available' : 'Unavailable'}
              </p>
              <p className="mt-1 text-xs text-gray-600">
                {eligibilityInfo?.label} · Alerts:{' '}
                {savedAuth.pushEnabled ? 'Enabled' : 'Not enabled'}
              </p>
            </div>
          </div>

          {/* Active blood requirements list */}
          <section
            aria-labelledby="donor-active-requests-heading"
            className="space-y-3 rounded-[4px] border border-gray-300 bg-white p-4"
          >
            <h2
              id="donor-active-requests-heading"
              className="text-base font-bold text-[#1F2937]"
            >
              Active blood requirements ({activeRequests.length})
            </h2>

            {loadingRequests ? (
              <p className="text-sm text-gray-600">
                Loading active requirements...
              </p>
            ) : activeRequests.length === 0 ? (
              <p className="text-sm text-gray-700">
                No active blood requirements right now.
              </p>
            ) : (
              <ul className="divide-y divide-gray-200 border-t border-gray-200">
                {activeRequests.map((req) => {
                  const remaining = Math.max(
                    0,
                    req.units_needed - req.units_fulfilled
                  );
                  return (
                    <li
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                    >
                      <div>
                        <p className="font-bold text-[#1F2937]">
                          {req.blood_group} — {remaining} unit
                          {remaining === 1 ? '' : 's'} needed{' '}
                          <span
                            className={
                              req.urgency === 'critical'
                                ? 'text-[#B3261E]'
                                : 'font-normal text-gray-700'
                            }
                          >
                            ({formatUrgencyLabel(req.urgency)})
                          </span>
                        </p>
                        <p className="text-xs text-gray-600">
                          {req.hospital_name}, {req.location}
                        </p>
                      </div>

                      <Link
                        href={`/requests/${req.id}`}
                        className="inline-flex min-h-[44px] items-center rounded-[4px] bg-[#B3261E] px-3 py-2 text-xs font-medium text-white no-underline hover:bg-[#8F1D17]"
                      >
                        View &amp; respond
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section
            aria-labelledby="self-manage-heading"
            className="rounded-[4px] border border-gray-300 bg-white p-4"
          >
            <h2
              id="self-manage-heading"
              className="text-base font-bold text-[#1F2937]"
            >
              Alerts &amp; availability
            </h2>

          {successMessage ? (
            <p
              role="status"
              className="mt-3 rounded-[4px] border border-gray-400 bg-gray-50 p-3 text-sm text-[#1F2937]"
            >
              {successMessage}
            </p>
          ) : null}

          {selfMessage ? (
            <p
              role="status"
              className="mt-3 rounded-[4px] border border-gray-400 bg-gray-50 p-3 text-sm text-[#1F2937]"
            >
              {selfMessage}
            </p>
          ) : null}

          {selfError ? (
            <p
              role="alert"
              className="mt-3 rounded-[4px] border border-[#B3261E] bg-white p-3 text-sm text-[#B3261E]"
            >
              {selfError}
            </p>
          ) : null}

          <div className="mt-4 rounded-[4px] border border-gray-300 bg-gray-50 p-3">
            <h3 className="text-sm font-bold text-[#1F2937]">
              Push alerts on this device
            </h3>
            <p className="mt-1 text-xs text-gray-700">
              Status:{' '}
              <strong>
                {savedAuth.pushEnabled ? 'Enabled' : 'Not enabled yet'}
              </strong>
              . Tap the button below to allow blood requirement alerts on this
              phone.
            </p>

            {pushMessage ? (
              <p
                role="status"
                className="mt-2 rounded-[4px] border border-gray-400 bg-white p-2 text-xs text-[#1F2937]"
              >
                {pushMessage}
              </p>
            ) : null}

            {pushError ? (
              <p
                role="alert"
                className="mt-2 rounded-[4px] border border-[#B3261E] bg-white p-2 text-xs text-[#B3261E]"
              >
                {pushError}
              </p>
            ) : null}

            <div className="mt-3">
              <button
                type="button"
                disabled={pushLoading}
                onClick={handleEnablePushNotifications}
                className={
                  savedAuth.pushEnabled
                    ? 'min-h-[44px] cursor-pointer rounded-[4px] border border-gray-400 bg-white px-4 py-2 text-sm font-medium text-[#1F2937] hover:bg-gray-100 disabled:opacity-60'
                    : 'min-h-[44px] cursor-pointer rounded-[4px] bg-[#B3261E] px-4 py-2 text-sm font-medium text-white hover:bg-[#8F1D17] disabled:opacity-60'
                }
              >
                {pushLoading
                  ? 'Enabling alerts...'
                  : savedAuth.pushEnabled
                    ? 'Refresh push alerts on this device'
                    : 'Enable push alerts'}
              </button>
            </div>
          </div>

          <form onSubmit={handleSelfUpdate} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label
                  htmlFor="self-last-donation"
                  className="block text-sm font-medium text-[#1F2937]"
                >
                  Last donation date (optional)
                </label>
                <input
                  id="self-last-donation"
                  type="date"
                  max={new Date().toISOString().split('T')[0]}
                  value={selfLastDonation}
                  onChange={(e) => setSelfLastDonation(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="flex items-end">
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-[#1F2937]">
                  <input
                    type="checkbox"
                    checked={selfAvailable}
                    onChange={(e) => setSelfAvailable(e.target.checked)}
                    className="h-5 w-5"
                  />
                  <span>Available to donate blood</span>
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={selfSaving}
                className="min-h-[44px] cursor-pointer rounded-[4px] bg-[#B3261E] px-4 py-2 text-sm font-medium text-white hover:bg-[#8F1D17] disabled:opacity-60"
              >
                {selfSaving ? 'Saving...' : 'Save status'}
              </button>

              <button
                type="button"
                disabled={selfSaving}
                onClick={handleStopNotifications}
                className="min-h-[44px] cursor-pointer rounded-[4px] border border-gray-400 bg-white px-4 py-2 text-sm font-medium text-[#1F2937] hover:bg-gray-100 disabled:opacity-60"
              >
                Stop notifications
              </button>
            </div>
          </form>

          {/* Link another device (e.g. laptop -> phone) */}
          <div className="mt-5 border-t border-gray-200 pt-4">
            <h3 className="text-sm font-bold text-[#1F2937]">
              Get alerts on your phone (link another device)
            </h3>
            <p className="mt-1 text-xs text-gray-700">
              If you registered on a laptop, copy your private phone link below,
              send it to your phone (for example on WhatsApp), open it on your
              phone, and tap <strong>Enable push alerts</strong>.
            </p>
            {copyLinkMessage ? (
              <p
                role="status"
                className="mt-2 break-all rounded-[4px] border border-gray-400 bg-gray-50 p-2 text-xs text-[#1F2937]"
              >
                {copyLinkMessage}
              </p>
            ) : null}
            <div className="mt-3">
              <button
                type="button"
                onClick={handleCopyPhoneLink}
                className="min-h-[44px] cursor-pointer rounded-[4px] border border-gray-400 bg-white px-4 py-2 text-sm font-medium text-[#1F2937] hover:bg-gray-100"
              >
                Copy phone link
              </button>
            </div>
          </div>
        </section>
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <h1 className="text-xl font-bold text-[#1F2937]">
              Blood Donor Registration
            </h1>
            <p className="mt-1 text-sm text-gray-700">
              Register with the NSS unit blood donor list. Your phone number is
              visible only to NSS coordinators and is never shown publicly.{' '}
              <Link
                href="/donor/login"
                className="font-medium text-[#1F2937] underline"
              >
                Already registered? Donor login
              </Link>
            </p>
          </div>

          {isDesktopDevice ? (
            <p className="rounded-[4px] border border-gray-300 bg-gray-50 p-3 text-xs text-gray-700">
              <strong>Tip:</strong> For reliable mobile blood alerts, open
              JEEVA-B on your phone to register. If you register on a laptop,
              you can link your phone afterward from your Donor Dashboard.
            </p>
          ) : null}

          <div className="rounded-[4px] border border-gray-300 bg-white p-3 text-sm">
            <button
              type="button"
              onClick={() => setShowManualLink((v) => !v)}
              className="min-h-[36px] cursor-pointer font-medium text-[#1F2937] underline"
            >
              {showManualLink
                ? 'Hide device link form'
                : 'Already registered on another device? Link this phone'}
            </button>

            {showManualLink ? (
              <div className="mt-3 space-y-2 border-t border-gray-200 pt-3">
                <label
                  htmlFor="manual-link-input"
                  className="block text-xs font-medium text-[#1F2937]"
                >
                  Paste your phone link copied from your Donor Dashboard
                </label>
                <input
                  id="manual-link-input"
                  type="text"
                  placeholder="https://.../register#link=..."
                  value={manualLinkInput}
                  onChange={(e) => setManualLinkInput(e.target.value)}
                  className={inputClass}
                />
                {linkError ? (
                  <p role="alert" className="text-xs text-[#B3261E]">
                    {linkError}
                  </p>
                ) : null}
                <button
                  type="button"
                  disabled={linkingDevice}
                  onClick={() => {
                    const parsed = parseLinkString(manualLinkInput);
                    if (!parsed) {
                      setLinkError(
                        'Paste the full phone link copied from your Donor Dashboard.'
                      );
                      return;
                    }
                    linkWithCredentials(parsed.donorId, parsed.editKey);
                  }}
                  className="min-h-[44px] cursor-pointer rounded-[4px] bg-[#B3261E] px-4 py-2 text-xs font-medium text-white hover:bg-[#8F1D17] disabled:opacity-60"
                >
                  {linkingDevice ? 'Linking...' : 'Link this device'}
                </button>
              </div>
            ) : null}
          </div>

          {!eligibilityPassed ? (
            <EligibilityCheck
              onPass={({ neverDonated: never, lastDonationDate: lastDate }) => {
                setNeverDonated(never);
                setLastDonationDate(lastDate);
                setEligibilityPassed(true);
              }}
            />
          ) : (
        <form
          onSubmit={handleRegisterSubmit}
          noValidate
          className="space-y-4 rounded-[4px] border border-gray-300 bg-white p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#1F2937]">
              Step 2: Donor details
            </h2>
            <span className="text-xs font-medium text-gray-600">
              Eligibility check passed
            </span>
          </div>

          {formError ? (
            <p
              role="alert"
              className="rounded-[4px] border border-[#B3261E] bg-white p-3 text-sm text-[#B3261E]"
            >
              {formError}
            </p>
          ) : null}

          {/* Hidden honeypot field */}
          <div className="sr-only" aria-hidden="true">
            <label htmlFor="website">Leave this field empty</label>
            <input
              id="website"
              name="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="fullName"
                className="block text-sm font-medium text-[#1F2937]"
              >
                Full name *
              </label>
              <input
                id="fullName"
                name="fullName"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                aria-invalid={Boolean(fieldErrors.fullName)}
                className={inputClass}
              />
              {fieldErrors.fullName ? (
                <p className="mt-1 text-xs text-[#B3261E]">
                  {fieldErrors.fullName}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="phone"
                className="block text-sm font-medium text-[#1F2937]"
              >
                Mobile number (10-digit Indian) *
              </label>
              <input
                id="phone"
                name="phone"
                type="tel"
                inputMode="tel"
                required
                placeholder="9876543210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                onBlur={() => setPhone(normalizeIndianPhone(phone))}
                aria-invalid={Boolean(fieldErrors.phone)}
                className={inputClass}
              />
              {fieldErrors.phone ? (
                <p className="mt-1 text-xs text-[#B3261E]">
                  {fieldErrors.phone}
                </p>
              ) : (
                <p className="mt-1 text-xs text-gray-600">
                  Spaces, +91, or a leading 0 are removed automatically.
                </p>
              )}
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="password"
                className="block text-sm font-medium text-[#1F2937]"
              >
                Password (minimum 6 characters, used for Donor Login) *
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(fieldErrors.password)}
                className={inputClass}
              />
              {fieldErrors.password ? (
                <p className="mt-1 text-xs text-[#B3261E]">
                  {fieldErrors.password}
                </p>
              ) : null}
            </div>

            <CampusCombobox
              options={organizations}
              loading={loadingOrgs}
              selectedId={organizationId}
              onSelect={(opt) => {
                if (!opt) {
                  setOrganizationId('');
                  setCampusName('');
                } else {
                  setOrganizationId(opt.id);
                  setCampusName(
                    opt.location ? `${opt.name} (${opt.location})` : opt.name
                  );
                }
              }}
              error={fieldErrors.campusName}
            />

            <div>
              <label
                htmlFor="bloodGroup"
                className="block text-sm font-medium text-[#1F2937]"
              >
                Blood group *
              </label>
              <select
                id="bloodGroup"
                name="bloodGroup"
                required
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                aria-invalid={Boolean(fieldErrors.bloodGroup)}
                className={inputClass}
              >
                <option value="">Select blood group</option>
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
              {fieldErrors.bloodGroup ? (
                <p className="mt-1 text-xs text-[#B3261E]">
                  {fieldErrors.bloodGroup}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="className"
                className="block text-sm font-medium text-[#1F2937]"
              >
                Class / Department *
              </label>
              <select
                id="className"
                name="className"
                required
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                aria-invalid={Boolean(fieldErrors.className)}
                className={inputClass}
              >
                <option value="">Select class</option>
                {CLASS_OPTIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              {fieldErrors.className ? (
                <p className="mt-1 text-xs text-[#B3261E]">
                  {fieldErrors.className}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="division"
                className="block text-sm font-medium text-[#1F2937]"
              >
                Division *
              </label>
              <select
                id="division"
                name="division"
                required
                value={division}
                onChange={(e) => setDivision(e.target.value)}
                aria-invalid={Boolean(fieldErrors.division)}
                className={inputClass}
              >
                <option value="">Select division</option>
                {DIVISION_OPTIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              {fieldErrors.division ? (
                <p className="mt-1 text-xs text-[#B3261E]">
                  {fieldErrors.division}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="year"
                className="block text-sm font-medium text-[#1F2937]"
              >
                Year *
              </label>
              <select
                id="year"
                name="year"
                required
                value={year}
                onChange={(e) => setYear(e.target.value)}
                aria-invalid={Boolean(fieldErrors.year)}
                className={inputClass}
              >
                <option value="">Select year</option>
                {YEAR_OPTIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              {fieldErrors.year ? (
                <p className="mt-1 text-xs text-[#B3261E]">
                  {fieldErrors.year}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="semester"
                className="block text-sm font-medium text-[#1F2937]"
              >
                Semester *
              </label>
              <select
                id="semester"
                name="semester"
                required
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                aria-invalid={Boolean(fieldErrors.semester)}
                className={inputClass}
              >
                <option value="">Select semester</option>
                {SEMESTER_OPTIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              {fieldErrors.semester ? (
                <p className="mt-1 text-xs text-[#B3261E]">
                  {fieldErrors.semester}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="lastDonationDate"
                className="block text-sm font-medium text-[#1F2937]"
              >
                Last donation date (optional)
              </label>
              <input
                id="lastDonationDate"
                name="lastDonationDate"
                type="date"
                max={new Date().toISOString().split('T')[0]}
                disabled={neverDonated}
                value={neverDonated ? '' : lastDonationDate}
                onChange={(e) => setLastDonationDate(e.target.value)}
                aria-invalid={Boolean(fieldErrors.lastDonationDate)}
                className={`${inputClass} disabled:bg-gray-100 disabled:text-gray-500`}
              />
              <label className="mt-2 flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-[#1F2937]">
                <input
                  type="checkbox"
                  checked={neverDonated}
                  onChange={(e) => {
                    setNeverDonated(e.target.checked);
                    if (e.target.checked) setLastDonationDate('');
                  }}
                  className="h-5 w-5"
                />
                <span>Never donated before</span>
              </label>
              {fieldErrors.lastDonationDate ? (
                <p className="mt-1 text-xs text-[#B3261E]">
                  {fieldErrors.lastDonationDate}
                </p>
              ) : null}
            </div>

            <div className="flex items-start pt-2 md:pt-6">
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-[#1F2937]">
                <input
                  type="checkbox"
                  checked={isAvailable}
                  onChange={(e) => setIsAvailable(e.target.checked)}
                  className="h-5 w-5"
                />
                <span>Available to donate blood</span>
              </label>
            </div>
          </div>

          <div className="space-y-2 border-t border-gray-200 pt-4">
            <div>
              <label className="flex min-h-[44px] cursor-pointer items-start gap-2 text-sm text-[#1F2937]">
                <input
                  type="checkbox"
                  required
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="mt-1 h-5 w-5 shrink-0"
                />
                <span>
                  I agree to be contacted for blood donation requests. *
                </span>
              </label>
              {fieldErrors.consentAccepted ? (
                <p className="mt-1 text-xs text-[#B3261E]">
                  {fieldErrors.consentAccepted}
                </p>
              ) : null}
            </div>

            <div>
              <label className="flex min-h-[44px] cursor-pointer items-start gap-2 text-sm text-[#1F2937]">
                <input
                  type="checkbox"
                  required
                  checked={eligibilityConfirmed}
                  onChange={(e) => setEligibilityConfirmed(e.target.checked)}
                  className="mt-1 h-5 w-5 shrink-0"
                />
                <span>
                  I am 18 or older and in good health to donate blood. *
                </span>
              </label>
              {fieldErrors.eligibilityConfirmed ? (
                <p className="mt-1 text-xs text-[#B3261E]">
                  {fieldErrors.eligibilityConfirmed}
                </p>
              ) : null}
            </div>
          </div>

          <TurnstileWidget
            siteKey={turnstileSiteKey}
            onToken={setTurnstileToken}
            resetCounter={turnstileReset}
          />

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] w-full cursor-pointer rounded-[4px] bg-[#B3261E] px-5 py-2 text-sm font-medium text-white hover:bg-[#8F1D17] disabled:opacity-60 md:w-auto"
            >
              {submitting ? 'Registering...' : 'Register as donor'}
            </button>
          </div>
        </form>
          )}
        </div>
      )}
    </div>
  );
}
