import { BLOOD_GROUPS, type BloodGroup } from '@/config/college';
import { normalizeIndianPhone } from '@/lib/donor-registration/validation';
import type { RequestStatus, RequestUrgency } from '@/lib/types/database';

export const URGENCY_OPTIONS: { value: RequestUrgency; label: string }[] = [
  { value: 'critical', label: 'Critical' },
  { value: 'within_24h', label: 'Within 24 hours' },
  { value: 'planned', label: 'Planned' },
];

export function formatUrgencyLabel(urgency: RequestUrgency): string {
  switch (urgency) {
    case 'critical':
      return 'Critical';
    case 'within_24h':
      return 'Within 24 hours';
    case 'planned':
      return 'Planned';
  }
}

export function formatStatusLabel(status: RequestStatus): string {
  switch (status) {
    case 'active':
      return 'Active';
    case 'fulfilled':
      return 'Fulfilled';
    case 'closed':
      return 'Closed';
    case 'expired':
      return 'Expired';
  }
}

export interface BloodRequestInput {
  bloodGroup: string;
  unitsNeeded: number | string;
  unitsFulfilled?: number | string;
  hospitalName: string;
  location: string;
  urgency: string;
  patientNote?: string | null;
  contactName: string;
  contactPhone: string;
  expiresAt: string;
}

export interface ValidatedBloodRequest {
  blood_group: BloodGroup;
  units_needed: number;
  units_fulfilled: number;
  hospital_name: string;
  location: string;
  urgency: RequestUrgency;
  patient_note: string | null;
  contact_name: string;
  contact_phone: string;
  expires_at: string;
}

export type BloodRequestValidationErrors = Partial<
  Record<keyof BloodRequestInput | 'form', string>
>;

const INDIAN_MOBILE_REGEX = /^[6-9][0-9]{9}$/;
const VALID_URGENCIES: RequestUrgency[] = ['critical', 'within_24h', 'planned'];

export function validateBloodRequest(
  input: BloodRequestInput,
  options: { isEdit?: boolean } = {}
):
  | { ok: true; data: ValidatedBloodRequest }
  | { ok: false; errors: BloodRequestValidationErrors } {
  const errors: BloodRequestValidationErrors = {};

  if (!BLOOD_GROUPS.includes(input.bloodGroup as BloodGroup)) {
    errors.bloodGroup = 'Select a valid blood group.';
  }

  const unitsNeeded = Number(input.unitsNeeded);
  if (
    !Number.isInteger(unitsNeeded) ||
    unitsNeeded < 1 ||
    unitsNeeded > 50
  ) {
    errors.unitsNeeded = 'Enter a whole number of units between 1 and 50.';
  }

  const unitsFulfilled =
    input.unitsFulfilled === undefined || input.unitsFulfilled === ''
      ? 0
      : Number(input.unitsFulfilled);
  if (
    !Number.isInteger(unitsFulfilled) ||
    unitsFulfilled < 0 ||
    unitsFulfilled > 50
  ) {
    errors.unitsFulfilled = 'Enter a whole number of fulfilled units (0 or more).';
  }

  const hospitalName = (input.hospitalName || '').trim();
  if (hospitalName.length < 2 || hospitalName.length > 150) {
    errors.hospitalName = 'Enter the hospital name (2 to 150 characters).';
  }

  const location = (input.location || '').trim();
  if (location.length < 2 || location.length > 150) {
    errors.location = 'Enter the hospital location / town (2 to 150 characters).';
  }

  if (!VALID_URGENCIES.includes(input.urgency as RequestUrgency)) {
    errors.urgency = 'Select an urgency level.';
  }

  const patientNote = (input.patientNote || '').trim();
  if (patientNote.length > 300) {
    errors.patientNote = 'Patient note must be 300 characters or fewer.';
  }

  const contactName = (input.contactName || '').trim();
  if (contactName.length < 2 || contactName.length > 120) {
    errors.contactName = 'Enter the coordinator or bystander contact name.';
  }

  const contactPhone = normalizeIndianPhone(input.contactPhone || '');
  if (!INDIAN_MOBILE_REGEX.test(contactPhone)) {
    errors.contactPhone =
      'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.';
  }

  const expiresDate = input.expiresAt ? new Date(input.expiresAt) : null;
  if (!expiresDate || Number.isNaN(expiresDate.getTime())) {
    errors.expiresAt = 'Enter a valid expiry date and time.';
  } else if (!options.isEdit && expiresDate.getTime() <= Date.now()) {
    errors.expiresAt = 'Expiry time must be in the future.';
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      blood_group: input.bloodGroup as BloodGroup,
      units_needed: unitsNeeded,
      units_fulfilled: unitsFulfilled,
      hospital_name: hospitalName,
      location,
      urgency: input.urgency as RequestUrgency,
      patient_note: patientNote ? patientNote : null,
      contact_name: contactName,
      contact_phone: contactPhone,
      expires_at: expiresDate!.toISOString(),
    },
  };
}
