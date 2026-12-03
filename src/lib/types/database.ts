import type {
  BloodGroup,
  ClassOption,
  DivisionOption,
  SemesterOption,
  YearOption,
} from '@/config/college';

export type RequestUrgency = 'critical' | 'within_24h' | 'planned';
export type RequestStatus = 'active' | 'fulfilled' | 'closed' | 'expired';
export type ResponseStatus = 'notified' | 'seen' | 'can_donate' | 'cannot_donate';
export type NotificationStatus = 'queued' | 'sent' | 'failed' | 'retried';

export interface Organization {
  id: string;
  name: string;
  campuses: string[];
  eligibility_days: number;
  duplicate_request_window_minutes: number;
  created_at: string;
}

export interface Donor {
  id: string;
  organization_id: string;
  full_name: string;
  campus_name: string;
  blood_group: BloodGroup;
  class: ClassOption;
  division: DivisionOption;
  year: YearOption;
  semester: SemesterOption;
  phone: string;
  last_donation_date: string | null;
  is_available: boolean;
  consent_given_at: string;
  eligibility_confirmed_at: string;
  notifications_enabled: boolean;
  is_active: boolean;
  created_at: string;
}

export type UserRole = 'admin' | 'root';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface AdminProfile {
  id: string;
  organization_id: string;
  full_name: string;
  role: UserRole;
  phone: string;
  email: string | null;
  approval_status: ApprovalStatus;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
}

export interface BloodRequest {
  id: string;
  organization_id: string;
  blood_group: BloodGroup;
  units_needed: number;
  units_fulfilled: number;
  hospital_name: string;
  location: string;
  urgency: RequestUrgency;
  patient_note: string | null;
  contact_name: string;
  contact_phone: string;
  status: RequestStatus;
  expires_at: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}
