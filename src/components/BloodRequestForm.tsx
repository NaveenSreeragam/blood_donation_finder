'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { BLOOD_GROUPS } from '@/config/college';
import { normalizeIndianPhone } from '@/lib/donor-registration/validation';
import {
  URGENCY_OPTIONS,
  formatStatusLabel,
  type BloodRequestValidationErrors,
} from '@/lib/requests/validation';
import type { BloodRequest, RequestUrgency } from '@/lib/types/database';

interface BloodRequestFormProps {
  mode: 'create' | 'edit';
  initialRequest?: BloodRequest;
  defaultContactName?: string;
  defaultContactPhone?: string;
}

function toLocalDateTimeInput(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function defaultExpiryForUrgency(urgency: RequestUrgency): string {
  const hours = urgency === 'critical' ? 6 : urgency === 'within_24h' ? 24 : 72;
  return toLocalDateTimeInput(
    new Date(Date.now() + hours * 3600 * 1000).toISOString()
  );
}

export function BloodRequestForm({
  mode,
  initialRequest,
  defaultContactName = '',
  defaultContactPhone = '',
}: BloodRequestFormProps) {
  const router = useRouter();

  const [bloodGroup, setBloodGroup] = useState<string>(
    initialRequest?.blood_group || ''
  );
  const [unitsNeeded, setUnitsNeeded] = useState<string>(
    initialRequest ? String(initialRequest.units_needed) : '1'
  );
  const [unitsFulfilled, setUnitsFulfilled] = useState<string>(
    initialRequest ? String(initialRequest.units_fulfilled) : '0'
  );
  const [hospitalName, setHospitalName] = useState(
    initialRequest?.hospital_name || ''
  );
  const [location, setLocation] = useState(initialRequest?.location || '');
  const [urgency, setUrgency] = useState<RequestUrgency>(
    initialRequest?.urgency || 'within_24h'
  );
  const [patientNote, setPatientNote] = useState(
    initialRequest?.patient_note || ''
  );
  const [contactName, setContactName] = useState(
    initialRequest?.contact_name || defaultContactName
  );
  const [contactPhone, setContactPhone] = useState(
    initialRequest?.contact_phone || defaultContactPhone
  );
  const [expiresAt, setExpiresAt] = useState(
    initialRequest
      ? toLocalDateTimeInput(initialRequest.expires_at)
      : defaultExpiryForUrgency('within_24h')
  );

  const [submitting, setSubmitting] = useState(false);
  const [closing, setClosing] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<BloodRequestValidationErrors>(
    {}
  );
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const numericNeeded = Math.max(0, Number(unitsNeeded) || 0);
  const numericFulfilled = Math.max(0, Number(unitsFulfilled) || 0);
  const unitsRemaining = Math.max(0, numericNeeded - numericFulfilled);

  function handleUrgencyChange(nextUrgency: RequestUrgency) {
    setUrgency(nextUrgency);
    if (mode === 'create') {
      setExpiresAt(defaultExpiryForUrgency(nextUrgency));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setFormError('');
    setSuccessMessage('');

    const normalizedPhone = normalizeIndianPhone(contactPhone);
    setContactPhone(normalizedPhone);

    const parsedExpiry = expiresAt ? new Date(expiresAt) : null;
    const expiresIso =
      parsedExpiry && !Number.isNaN(parsedExpiry.getTime())
        ? parsedExpiry.toISOString()
        : '';

    setSubmitting(true);
    try {
      const endpoint =
        mode === 'create'
          ? '/api/admin/requests'
          : `/api/admin/requests/${initialRequest!.id}`;
      const method = mode === 'create' ? 'POST' : 'PATCH';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bloodGroup,
          unitsNeeded: Number(unitsNeeded),
          unitsFulfilled: mode === 'edit' ? Number(unitsFulfilled) : 0,
          hospitalName,
          location,
          urgency,
          patientNote,
          contactName,
          contactPhone: normalizedPhone,
          expiresAt: expiresIso,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        setFormError(data.error || 'Could not save blood requirement.');
        return;
      }

      if (mode === 'create') {
        const eligible = data.alertSummary?.eligibleDonors ?? 0;
        const sent = data.alertSummary?.sent ?? 0;
        router.push(
          `/admin/requests/${data.request.id}?created=1&eligible=${eligible}&sent=${sent}`
        );
        router.refresh();
      } else {
        setSuccessMessage(
          data.request?.status === 'fulfilled'
            ? 'Requirement saved and automatically marked as Fulfilled.'
            : 'Requirement changes saved.'
        );
        router.refresh();
      }
    } catch {
      setFormError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCloseRequest() {
    if (!initialRequest) return;
    const confirmed = window.confirm(
      `Close the ${initialRequest.blood_group} requirement at ${initialRequest.hospital_name}?`
    );
    if (!confirmed) return;

    setClosing(true);
    setFormError('');
    try {
      const res = await fetch(`/api/admin/requests/${initialRequest.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'close' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Could not close requirement.');
        return;
      }
      router.push('/admin/requests');
      router.refresh();
    } catch {
      setFormError('Network error while closing requirement.');
    } finally {
      setClosing(false);
    }
  }

  const inputClass =
    'mt-1 block w-full min-h-[44px] rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-sm text-[#1F2937]';

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="space-y-4 rounded-[4px] border border-gray-300 bg-white p-4"
    >
      {initialRequest ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 pb-3 text-sm">
          <div>
            Status:{' '}
            <strong>{formatStatusLabel(initialRequest.status)}</strong>
          </div>
          <div>
            Units remaining: <strong>{unitsRemaining}</strong> (
            {numericFulfilled} of {numericNeeded} fulfilled)
          </div>
        </div>
      ) : null}

      {formError ? (
        <p
          role="alert"
          className="rounded-[4px] border border-[#B3261E] bg-white p-3 text-sm text-[#B3261E]"
        >
          {formError}
        </p>
      ) : null}

      {successMessage ? (
        <p
          role="status"
          className="rounded-[4px] border border-gray-400 bg-gray-50 p-3 text-sm text-[#1F2937]"
        >
          {successMessage}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label
            htmlFor="bloodGroup"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Blood group *
          </label>
          <select
            id="bloodGroup"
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
            htmlFor="urgency"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Urgency *
          </label>
          <select
            id="urgency"
            required
            value={urgency}
            onChange={(e) =>
              handleUrgencyChange(e.target.value as RequestUrgency)
            }
            aria-invalid={Boolean(fieldErrors.urgency)}
            className={inputClass}
          >
            {URGENCY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {fieldErrors.urgency ? (
            <p className="mt-1 text-xs text-[#B3261E]">{fieldErrors.urgency}</p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="unitsNeeded"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Units needed *
          </label>
          <input
            id="unitsNeeded"
            type="number"
            min={1}
            max={50}
            required
            value={unitsNeeded}
            onChange={(e) => setUnitsNeeded(e.target.value)}
            aria-invalid={Boolean(fieldErrors.unitsNeeded)}
            className={inputClass}
          />
          {fieldErrors.unitsNeeded ? (
            <p className="mt-1 text-xs text-[#B3261E]">
              {fieldErrors.unitsNeeded}
            </p>
          ) : null}
        </div>

        {mode === 'edit' ? (
          <div>
            <label
              htmlFor="unitsFulfilled"
              className="block text-sm font-medium text-[#1F2937]"
            >
              Units fulfilled *
            </label>
            <input
              id="unitsFulfilled"
              type="number"
              min={0}
              max={50}
              required
              value={unitsFulfilled}
              onChange={(e) => setUnitsFulfilled(e.target.value)}
              aria-invalid={Boolean(fieldErrors.unitsFulfilled)}
              className={inputClass}
            />
            <p className="mt-1 text-xs text-gray-600">
              Setting this equal to units needed automatically marks the
              requirement as Fulfilled.
            </p>
            {fieldErrors.unitsFulfilled ? (
              <p className="mt-1 text-xs text-[#B3261E]">
                {fieldErrors.unitsFulfilled}
              </p>
            ) : null}
          </div>
        ) : (
          <div>
            <label
              htmlFor="expiresAt"
              className="block text-sm font-medium text-[#1F2937]"
            >
              Expires at *
            </label>
            <input
              id="expiresAt"
              type="datetime-local"
              required
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              aria-invalid={Boolean(fieldErrors.expiresAt)}
              className={inputClass}
            />
            {fieldErrors.expiresAt ? (
              <p className="mt-1 text-xs text-[#B3261E]">
                {fieldErrors.expiresAt}
              </p>
            ) : null}
          </div>
        )}

        <div>
          <label
            htmlFor="hospitalName"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Hospital name *
          </label>
          <input
            id="hospitalName"
            type="text"
            required
            placeholder="e.g. Medical College Hospital"
            value={hospitalName}
            onChange={(e) => setHospitalName(e.target.value)}
            aria-invalid={Boolean(fieldErrors.hospitalName)}
            className={inputClass}
          />
          {fieldErrors.hospitalName ? (
            <p className="mt-1 text-xs text-[#B3261E]">
              {fieldErrors.hospitalName}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="location"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Location / Town *
          </label>
          <input
            id="location"
            type="text"
            required
            placeholder="e.g. Thiruvananthapuram"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            aria-invalid={Boolean(fieldErrors.location)}
            className={inputClass}
          />
          {fieldErrors.location ? (
            <p className="mt-1 text-xs text-[#B3261E]">
              {fieldErrors.location}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="contactName"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Contact person name *
          </label>
          <input
            id="contactName"
            type="text"
            required
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
            aria-invalid={Boolean(fieldErrors.contactName)}
            className={inputClass}
          />
          {fieldErrors.contactName ? (
            <p className="mt-1 text-xs text-[#B3261E]">
              {fieldErrors.contactName}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="contactPhone"
            className="block text-sm font-medium text-[#1F2937]"
          >
            Contact mobile number *
          </label>
          <input
            id="contactPhone"
            type="tel"
            inputMode="tel"
            required
            placeholder="9876543210"
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            onBlur={() => setContactPhone(normalizeIndianPhone(contactPhone))}
            aria-invalid={Boolean(fieldErrors.contactPhone)}
            className={inputClass}
          />
          {fieldErrors.contactPhone ? (
            <p className="mt-1 text-xs text-[#B3261E]">
              {fieldErrors.contactPhone}
            </p>
          ) : null}
        </div>

        {mode === 'edit' ? (
          <div>
            <label
              htmlFor="expiresAt"
              className="block text-sm font-medium text-[#1F2937]"
            >
              Expires at *
            </label>
            <input
              id="expiresAt"
              type="datetime-local"
              required
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              aria-invalid={Boolean(fieldErrors.expiresAt)}
              className={inputClass}
            />
            {fieldErrors.expiresAt ? (
              <p className="mt-1 text-xs text-[#B3261E]">
                {fieldErrors.expiresAt}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      <div>
        <label
          htmlFor="patientNote"
          className="block text-sm font-medium text-[#1F2937]"
        >
          Ward / requirement note (optional)
        </label>
        <textarea
          id="patientNote"
          rows={3}
          maxLength={300}
          placeholder="e.g. Surgical ward, platelets needed before 5 PM. Do NOT enter full patient names."
          value={patientNote}
          onChange={(e) => setPatientNote(e.target.value)}
          aria-invalid={Boolean(fieldErrors.patientNote)}
          className="mt-1 block w-full rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-sm text-[#1F2937]"
        />
        <p className="mt-1 text-xs text-gray-600">
          For patient privacy, never store full patient names here.
        </p>
        {fieldErrors.patientNote ? (
          <p className="mt-1 text-xs text-[#B3261E]">
            {fieldErrors.patientNote}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-gray-200 pt-4">
        <button
          type="submit"
          disabled={submitting || closing}
          className="min-h-[44px] cursor-pointer rounded-[4px] bg-[#B3261E] px-5 py-2 text-sm font-medium text-white hover:bg-[#8F1D17] disabled:opacity-60"
        >
          {submitting
            ? 'Saving...'
            : mode === 'create'
              ? 'Create requirement'
              : 'Save changes'}
        </button>

        {mode === 'edit' && initialRequest?.status === 'active' ? (
          <button
            type="button"
            disabled={submitting || closing}
            onClick={handleCloseRequest}
            className="min-h-[44px] cursor-pointer rounded-[4px] border border-[#B3261E] bg-white px-4 py-2 text-sm font-medium text-[#B3261E] hover:bg-gray-100 disabled:opacity-60"
          >
            {closing ? 'Closing...' : 'Close requirement'}
          </button>
        ) : null}

        <Link
          href="/admin/requests"
          className="inline-flex min-h-[44px] items-center rounded-[4px] border border-gray-400 bg-white px-4 py-2 text-sm font-medium text-[#1F2937] no-underline hover:bg-gray-100"
        >
          Back to list
        </Link>
      </div>
    </form>
  );
}
