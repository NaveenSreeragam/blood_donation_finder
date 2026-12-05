/**
 * Configurable college / NSS unit settings.
 *
 * NOTE: CLASS_OPTIONS, DIVISION_OPTIONS, YEAR_OPTIONS, and SEMESTER_OPTIONS
 * must match the CHECK constraints in supabase/migrations/0001_initial_schema.sql.
 * If your college uses different values, update both this file and the DB constraint.
 */

export const BLOOD_GROUPS = [
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
] as const;

export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const CLASS_OPTIONS = [
  'B.Tech CS',
  'B.Tech EC',
  'B.Tech ME',
  'B.Tech CE',
  'B.Tech EEE',
  'B.Sc',
  'B.Com',
  'BA',
  'MCA',
  'M.Tech',
  'Faculty / Staff',
] as const;

export type ClassOption = (typeof CLASS_OPTIONS)[number];

export const DIVISION_OPTIONS = ['A', 'B', 'C', 'D', 'N/A'] as const;
export type DivisionOption = (typeof DIVISION_OPTIONS)[number];

export const YEAR_OPTIONS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year',
  'PG 1st Year',
  'PG 2nd Year',
  'Staff',
] as const;

export type YearOption = (typeof YEAR_OPTIONS)[number];

export const SEMESTER_OPTIONS = [
  'S1',
  'S2',
  'S3',
  'S4',
  'S5',
  'S6',
  'S7',
  'S8',
  'N/A',
] as const;

export type SemesterOption = (typeof SEMESTER_OPTIONS)[number];

export const COLLEGE_CONFIG = {
  eligibilityDays: Number(process.env.NEXT_PUBLIC_ELIGIBILITY_DAYS || 90),
};
