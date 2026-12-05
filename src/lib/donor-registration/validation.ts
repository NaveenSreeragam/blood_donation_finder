import {
  BLOOD_GROUPS,
  CLASS_OPTIONS,
  DIVISION_OPTIONS,
  SEMESTER_OPTIONS,
  YEAR_OPTIONS,
  type BloodGroup,
  type ClassOption,
  type DivisionOption,
  type SemesterOption,
  type YearOption,
} from '@/config/college';

export interface DonorRegistrationInput {
  fullName: string;
  organizationId: string;
  campusName: string;
  bloodGroup: string;
  className: string;
  division: string;
  year: string;
  semester: string;
  phone: string;
  password: string;
  lastDonationDate?: string | null;
  isAvailable: boolean;
  consentAccepted: boolean;
  eligibilityConfirmed: boolean;
  /** Hidden honeypot field — must always be empty */
  website?: string;
  /** Cloudflare Turnstile token (when enabled) */
  turnstileToken?: string;
}

export interface ValidatedDonorRegistration {
  fullName: string;
  organizationId: string;
  campusName: string;
  bloodGroup: BloodGroup;
  className: ClassOption;
  division: DivisionOption;
  year: YearOption;
  semester: SemesterOption;
  phone: string;
  password: string;
  lastDonationDate: string | null;
  isAvailable: boolean;
}

export type DonorValidationErrors = Partial<
  Record<keyof DonorRegistrationInput | 'form', string>
>;

/**
 * Normalises an Indian mobile number before validation:
 * - removes spaces, hyphens, dots, and parentheses
 * - strips leading +91 or 91 (when 12 digits)
 * - strips leading 0 (when 11 digits)
 */
export function normalizeIndianPhone(raw: string): string {
  let cleaned = raw.replace(/[\s\-().]/g, '');

  if (cleaned.startsWith('+91')) {
    cleaned = cleaned.slice(3);
  } else if (cleaned.startsWith('91') && cleaned.length === 12) {
    cleaned = cleaned.slice(2);
  } else if (cleaned.startsWith('0') && cleaned.length === 11) {
    cleaned = cleaned.slice(1);
  }

  return cleaned;
}

const INDIAN_MOBILE_REGEX = /^[6-9][0-9]{9}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateDonorRegistration(
  input: DonorRegistrationInput
):
  | { ok: true; data: ValidatedDonorRegistration }
  | { ok: false; errors: DonorValidationErrors } {
  const errors: DonorValidationErrors = {};

  const fullName = (input.fullName || '').trim();
  if (fullName.length < 2 || fullName.length > 120) {
    errors.fullName = 'Enter your full name (2 to 120 characters).';
  }

  const organizationId = (input.organizationId || '').trim();
  const campusName = (input.campusName || '').trim();
  if (!UUID_REGEX.test(organizationId)) {
    errors.campusName = 'Select your campus name from the list.';
  }

  if (!BLOOD_GROUPS.includes(input.bloodGroup as BloodGroup)) {
    errors.bloodGroup = 'Select a valid blood group.';
  }

  if (!CLASS_OPTIONS.includes(input.className as ClassOption)) {
    errors.className = 'Select a valid class / department.';
  }

  if (!DIVISION_OPTIONS.includes(input.division as DivisionOption)) {
    errors.division = 'Select a valid division.';
  }

  if (!YEAR_OPTIONS.includes(input.year as YearOption)) {
    errors.year = 'Select a valid year.';
  }

  if (!SEMESTER_OPTIONS.includes(input.semester as SemesterOption)) {
    errors.semester = 'Select a valid semester.';
  }

  const normalizedPhone = normalizeIndianPhone(input.phone || '');
  if (!INDIAN_MOBILE_REGEX.test(normalizedPhone)) {
    errors.phone =
      'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.';
  }

  const password = input.password || '';
  if (password.length < 6 || password.length > 72) {
    errors.password = 'Enter a password between 6 and 72 characters.';
  }

  let lastDonationDate: string | null = null;
  if (input.lastDonationDate && input.lastDonationDate.trim() !== '') {
    const trimmedDate = input.lastDonationDate.trim();
    if (!ISO_DATE_REGEX.test(trimmedDate)) {
      errors.lastDonationDate = 'Enter a valid date.';
    } else {
      const parsed = new Date(`${trimmedDate}T00:00:00Z`);
      const today = new Date();
      today.setUTCHours(23, 59, 59, 999);
      if (Number.isNaN(parsed.getTime()) || parsed > today) {
        errors.lastDonationDate =
          'Last donation date cannot be in the future.';
      } else {
        lastDonationDate = trimmedDate;
      }
    }
  }

  if (!input.consentAccepted) {
    errors.consentAccepted =
      'You must agree to be contacted for blood donation requests.';
  }

  if (!input.eligibilityConfirmed) {
    errors.eligibilityConfirmed =
      'You must confirm that you are 18 or older and in good health to donate blood.';
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      fullName,
      organizationId,
      campusName,
      bloodGroup: input.bloodGroup as BloodGroup,
      className: input.className as ClassOption,
      division: input.division as DivisionOption,
      year: input.year as YearOption,
      semester: input.semester as SemesterOption,
      phone: normalizedPhone,
      password,
      lastDonationDate,
      isAvailable: Boolean(input.isAvailable),
    },
  };
}
