'use client';

import { useState } from 'react';
import { COLLEGE_CONFIG } from '@/config/college';

type SexOption = 'male' | 'female' | 'other' | '';
type YesNo = 'yes' | 'no' | '';
type PregnancyOption = 'no' | 'pregnant_or_breastfeeding' | 'delivery_or_miscarriage' | '';

export interface EligibilityPassData {
  neverDonated: boolean;
  lastDonationDate: string;
}

interface EligibilityCheckProps {
  onPass: (data: EligibilityPassData) => void;
}

interface EligibilityResult {
  status: 'eligible' | 'temporary_wait' | 'permanent_ineligible' | 'general_ineligible';
  eligibleFromDate?: Date;
  daysRemaining?: number;
  reasons: string[];
}

function addDays(dateStr: string, days: number): Date | null {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + days);
  return d;
}

function addMonths(dateStr: string, months: number): Date | null {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  d.setMonth(d.getMonth() + months);
  return d;
}

function formatReadableDate(date: Date): string {
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function diffDaysFromToday(target: Date): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const targetMidnight = new Date(target);
  targetMidnight.setHours(0, 0, 0, 0);
  return Math.ceil(
    (targetMidnight.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
}

/**
 * 9-question NBTC-aligned donor eligibility pre-check.
 * Runs completely in the browser so medical answers are never stored in the DB.
 */
export function EligibilityCheck({ onPass }: EligibilityCheckProps) {
  const todayIso = new Date().toISOString().split('T')[0];

  const [sex, setSex] = useState<SexOption>('');
  const [ageEligible, setAgeEligible] = useState<YesNo>('');
  const [weightEligible, setWeightEligible] = useState<YesNo>('');

  const [neverDonated, setNeverDonated] = useState(false);
  const [lastDonationDate, setLastDonationDate] = useState('');

  const [tattooRecent, setTattooRecent] = useState<YesNo>('');
  const [tattooDate, setTattooDate] = useState('');

  const [surgeryRecent, setSurgeryRecent] = useState<YesNo>('');
  const [surgeryDate, setSurgeryDate] = useState('');

  const [infectionRecent, setInfectionRecent] = useState<YesNo>('');
  const [infectionDate, setInfectionDate] = useState('');

  const [pregnancyStatus, setPregnancyStatus] = useState<PregnancyOption>('');
  const [deliveryDate, setDeliveryDate] = useState('');

  const [chronicCondition, setChronicCondition] = useState<YesNo>('');

  const [validationError, setValidationError] = useState('');
  const [result, setResult] = useState<EligibilityResult | null>(null);

  function handleCheck(e: React.FormEvent) {
    e.preventDefault();
    setValidationError('');

    // Validate all required answers are filled
    if (!sex) {
      setValidationError('Please select your sex in Question 1.');
      return;
    }
    if (!ageEligible || !weightEligible) {
      setValidationError('Please answer Questions 2 and 3.');
      return;
    }
    if (!neverDonated && !lastDonationDate) {
      setValidationError(
        'Please enter your last blood donation date or select "Never donated" in Question 4.'
      );
      return;
    }
    if (!tattooRecent || (tattooRecent === 'yes' && !tattooDate)) {
      setValidationError(
        'Please complete Question 5 (including the date if you answered Yes).'
      );
      return;
    }
    if (!surgeryRecent || (surgeryRecent === 'yes' && !surgeryDate)) {
      setValidationError(
        'Please complete Question 6 (including the date if you answered Yes).'
      );
      return;
    }
    if (!infectionRecent || (infectionRecent === 'yes' && !infectionDate)) {
      setValidationError(
        'Please complete Question 7 (including the recovery date if you answered Yes).'
      );
      return;
    }
    if (sex === 'female') {
      if (
        !pregnancyStatus ||
        (pregnancyStatus === 'delivery_or_miscarriage' && !deliveryDate)
      ) {
        setValidationError(
          'Please complete Question 8 (including the date if applicable).'
        );
        return;
      }
    }
    if (!chronicCondition) {
      setValidationError('Please answer the final medical question.');
      return;
    }

    // 1. Permanent ineligibility check
    if (chronicCondition === 'yes') {
      setResult({
        status: 'permanent_ineligible',
        reasons: [
          'For your own safety and the safety of patients, blood donation is not permitted with these medical conditions.',
        ],
      });
      return;
    }

    // 2. General non-date ineligibility (age, weight, currently pregnant/breastfeeding)
    const generalReasons: string[] = [];
    if (ageEligible === 'no') {
      generalReasons.push('Donors must be between 18 and 65 years old.');
    }
    if (weightEligible === 'no') {
      generalReasons.push('Donors must weigh at least 45 kg.');
    }
    if (
      sex === 'female' &&
      pregnancyStatus === 'pregnant_or_breastfeeding'
    ) {
      generalReasons.push(
        'Blood donation is not eligible while currently pregnant or breastfeeding.'
      );
    }

    if (generalReasons.length > 0) {
      setResult({
        status: 'general_ineligible',
        reasons: generalReasons,
      });
      return;
    }

    // 3. Temporary wait checks (calculate the latest eligible-from date)
    const waitCandidates: Array<{ date: Date; reason: string }> = [];

    if (!neverDonated && lastDonationDate) {
      const gapDays = sex === 'female' ? 120 : COLLEGE_CONFIG.eligibilityDays;
      const nextDate = addDays(lastDonationDate, gapDays);
      if (nextDate && diffDaysFromToday(nextDate) > 0) {
        waitCandidates.push({
          date: nextDate,
          reason: `You must wait ${gapDays} days after your last blood donation.`,
        });
      }
    }

    if (tattooRecent === 'yes' && tattooDate) {
      const nextDate = addMonths(tattooDate, 12);
      if (nextDate && diffDaysFromToday(nextDate) > 0) {
        waitCandidates.push({
          date: nextDate,
          reason:
            'There is a 12-month waiting period after a tattoo, piercing, or acupuncture.',
        });
      }
    }

    if (surgeryRecent === 'yes' && surgeryDate) {
      const nextDate = addMonths(surgeryDate, 12);
      if (nextDate && diffDaysFromToday(nextDate) > 0) {
        waitCandidates.push({
          date: nextDate,
          reason:
            'There is a 12-month waiting period after surgery or a blood transfusion.',
        });
      }
    }

    if (infectionRecent === 'yes' && infectionDate) {
      const nextDate = addMonths(infectionDate, 12);
      if (nextDate && diffDaysFromToday(nextDate) > 0) {
        waitCandidates.push({
          date: nextDate,
          reason:
            'There is a 12-month waiting period after recovering from malaria, typhoid, dengue, or jaundice.',
        });
      }
    }

    if (
      sex === 'female' &&
      pregnancyStatus === 'delivery_or_miscarriage' &&
      deliveryDate
    ) {
      const nextDate = addMonths(deliveryDate, 12);
      if (nextDate && diffDaysFromToday(nextDate) > 0) {
        waitCandidates.push({
          date: nextDate,
          reason:
            'There is a 12-month waiting period after delivery or miscarriage.',
        });
      }
    }

    if (waitCandidates.length > 0) {
      waitCandidates.sort((a, b) => b.date.getTime() - a.date.getTime());
      const latest = waitCandidates[0].date;
      setResult({
        status: 'temporary_wait',
        eligibleFromDate: latest,
        daysRemaining: diffDaysFromToday(latest),
        reasons: waitCandidates.map((c) => c.reason),
      });
      return;
    }

    // All checks passed -> proceed to donor registration form
    onPass({
      neverDonated,
      lastDonationDate: neverDonated ? '' : lastDonationDate,
    });
  }

  const inputClass =
    'mt-2 block w-full max-w-xs min-h-[44px] rounded-[4px] border border-gray-300 bg-white px-3 py-2 text-sm text-[#1F2937]';

  if (result) {
    return (
      <section
        aria-labelledby="eligibility-result-heading"
        className="space-y-4 rounded-[4px] border border-gray-300 bg-white p-4"
      >
        <h2
          id="eligibility-result-heading"
          className="text-base font-bold text-[#1F2937]"
        >
          {result.status === 'permanent_ineligible'
            ? 'Thank you for your willingness to donate'
            : result.status === 'temporary_wait'
              ? 'Not eligible to donate today'
              : 'Not eligible to register right now'}
        </h2>

        {result.status === 'temporary_wait' && result.eligibleFromDate ? (
          <div className="rounded-[4px] border border-gray-400 bg-gray-50 p-3 text-sm text-[#1F2937]">
            <p className="font-bold">
              You can donate from {formatReadableDate(result.eligibleFromDate)}{' '}
              (in {result.daysRemaining} day
              {result.daysRemaining === 1 ? '' : 's'}).
            </p>
            <p className="mt-1 text-gray-700">
              Please return and register on or after that date.
            </p>
          </div>
        ) : null}

        {result.status === 'permanent_ineligible' ? (
          <p className="text-sm text-gray-700">
            Thank you for stepping forward to help others. Based on standard
            blood bank safety guidelines, you are not eligible to donate blood.
            You can still help by sharing active blood requirements with friends
            and classmates.
          </p>
        ) : null}

        <ul className="list-disc space-y-1 pl-5 text-sm text-gray-700">
          {result.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>

        <p className="border-t border-gray-200 pt-3 text-xs text-gray-600">
          Note: This is a basic self-check. Your answers are not saved. Final
          medical screening is always done by the blood bank doctor.
        </p>

        <button
          type="button"
          onClick={() => setResult(null)}
          className="min-h-[44px] cursor-pointer rounded-[4px] border border-gray-400 bg-white px-4 py-2 text-sm font-medium text-[#1F2937] hover:bg-gray-100"
        >
          Review or edit answers
        </button>
      </section>
    );
  }

  return (
    <form
      onSubmit={handleCheck}
      className="space-y-6 rounded-[4px] border border-gray-300 bg-white p-5 sm:p-6"
    >
      <div>
        <h2 className="text-base font-bold text-[#1F2937]">
          Step 1: Basic Eligibility Check
        </h2>
        <p className="mt-1 text-sm text-gray-700">
          Answer these quick questions before registering. Your medical answers
          are checked only on your device and are never stored in our database.
        </p>
      </div>

      {validationError ? (
        <p
          role="alert"
          className="rounded-[4px] border border-[#B3261E] bg-white p-3 text-sm text-[#B3261E]"
        >
          {validationError}
        </p>
      ) : null}

      {/* Q1: Sex */}
      <fieldset className="space-y-2 border-t border-gray-200 pt-3">
        <legend className="text-sm font-medium text-[#1F2937]">
          1. Sex *
        </legend>
        <div className="flex flex-wrap gap-4">
          {(
            [
              { value: 'male', label: 'Male' },
              { value: 'female', label: 'Female' },
              { value: 'other', label: 'Other' },
            ] as const
          ).map((opt) => (
            <label
              key={opt.value}
              className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-[#1F2937]"
            >
              <input
                type="radio"
                name="sex"
                value={opt.value}
                checked={sex === opt.value}
                onChange={() => setSex(opt.value)}
                className="h-4 w-4"
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {/* Q2: Age */}
      <fieldset className="space-y-2 border-t border-gray-200 pt-3">
        <legend className="text-sm font-medium text-[#1F2937]">
          2. Are you between 18 and 65 years old? *
        </legend>
        <div className="flex gap-6">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name="ageEligible"
              checked={ageEligible === 'yes'}
              onChange={() => setAgeEligible('yes')}
              className="h-4 w-4"
            />
            <span>Yes</span>
          </label>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name="ageEligible"
              checked={ageEligible === 'no'}
              onChange={() => setAgeEligible('no')}
              className="h-4 w-4"
            />
            <span>No</span>
          </label>
        </div>
      </fieldset>

      {/* Q3: Weight */}
      <fieldset className="space-y-2 border-t border-gray-200 pt-3">
        <legend className="text-sm font-medium text-[#1F2937]">
          3. Do you weigh at least 45 kg? *
        </legend>
        <div className="flex gap-6">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name="weightEligible"
              checked={weightEligible === 'yes'}
              onChange={() => setWeightEligible('yes')}
              className="h-4 w-4"
            />
            <span>Yes</span>
          </label>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name="weightEligible"
              checked={weightEligible === 'no'}
              onChange={() => setWeightEligible('no')}
              className="h-4 w-4"
            />
            <span>No</span>
          </label>
        </div>
      </fieldset>

      {/* Q4: Last donation date */}
      <div className="space-y-2 border-t border-gray-200 pt-3">
        <label
          htmlFor="elig-last-donation"
          className="block text-sm font-medium text-[#1F2937]"
        >
          4. When did you last donate blood? *
        </label>
        <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-[#1F2937]">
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
        {!neverDonated ? (
          <input
            id="elig-last-donation"
            type="date"
            max={todayIso}
            value={lastDonationDate}
            onChange={(e) => setLastDonationDate(e.target.value)}
            className={inputClass}
          />
        ) : null}
      </div>

      {/* Q5: Tattoo / piercing / acupuncture */}
      <fieldset className="space-y-2 border-t border-gray-200 pt-3">
        <legend className="text-sm font-medium text-[#1F2937]">
          5. Have you had a tattoo, piercing, or acupuncture in the last 12
          months? *
        </legend>
        <div className="flex gap-6">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name="tattooRecent"
              checked={tattooRecent === 'no'}
              onChange={() => {
                setTattooRecent('no');
                setTattooDate('');
              }}
              className="h-4 w-4"
            />
            <span>No</span>
          </label>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name="tattooRecent"
              checked={tattooRecent === 'yes'}
              onChange={() => setTattooRecent('yes')}
              className="h-4 w-4"
            />
            <span>Yes</span>
          </label>
        </div>
        {tattooRecent === 'yes' ? (
          <div>
            <label
              htmlFor="tattooDate"
              className="block text-xs text-gray-700"
            >
              Date of tattoo, piercing, or acupuncture *
            </label>
            <input
              id="tattooDate"
              type="date"
              max={todayIso}
              value={tattooDate}
              onChange={(e) => setTattooDate(e.target.value)}
              className={inputClass}
            />
          </div>
        ) : null}
      </fieldset>

      {/* Q6: Surgery / transfusion */}
      <fieldset className="space-y-2 border-t border-gray-200 pt-3">
        <legend className="text-sm font-medium text-[#1F2937]">
          6. Have you had surgery or a blood transfusion in the last 12 months?
          *
        </legend>
        <div className="flex gap-6">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name="surgeryRecent"
              checked={surgeryRecent === 'no'}
              onChange={() => {
                setSurgeryRecent('no');
                setSurgeryDate('');
              }}
              className="h-4 w-4"
            />
            <span>No</span>
          </label>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name="surgeryRecent"
              checked={surgeryRecent === 'yes'}
              onChange={() => setSurgeryRecent('yes')}
              className="h-4 w-4"
            />
            <span>Yes</span>
          </label>
        </div>
        {surgeryRecent === 'yes' ? (
          <div>
            <label
              htmlFor="surgeryDate"
              className="block text-xs text-gray-700"
            >
              Date of surgery or blood transfusion *
            </label>
            <input
              id="surgeryDate"
              type="date"
              max={todayIso}
              value={surgeryDate}
              onChange={(e) => setSurgeryDate(e.target.value)}
              className={inputClass}
            />
          </div>
        ) : null}
      </fieldset>

      {/* Q7: Malaria / typhoid / dengue / jaundice */}
      <fieldset className="space-y-2 border-t border-gray-200 pt-3">
        <legend className="text-sm font-medium text-[#1F2937]">
          7. Have you had malaria, typhoid, dengue, or jaundice in the last 12
          months? *
        </legend>
        <div className="flex gap-6">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name="infectionRecent"
              checked={infectionRecent === 'no'}
              onChange={() => {
                setInfectionRecent('no');
                setInfectionDate('');
              }}
              className="h-4 w-4"
            />
            <span>No</span>
          </label>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name="infectionRecent"
              checked={infectionRecent === 'yes'}
              onChange={() => setInfectionRecent('yes')}
              className="h-4 w-4"
            />
            <span>Yes</span>
          </label>
        </div>
        {infectionRecent === 'yes' ? (
          <div>
            <label
              htmlFor="infectionDate"
              className="block text-xs text-gray-700"
            >
              Date of recovery *
            </label>
            <input
              id="infectionDate"
              type="date"
              max={todayIso}
              value={infectionDate}
              onChange={(e) => setInfectionDate(e.target.value)}
              className={inputClass}
            />
          </div>
        ) : null}
      </fieldset>

      {/* Q8: Women only */}
      {sex === 'female' ? (
        <fieldset className="space-y-2 border-t border-gray-200 pt-3">
          <legend className="text-sm font-medium text-[#1F2937]">
            8. Are you pregnant, breastfeeding, or did you deliver or miscarry
            in the last 12 months? *
          </legend>
          <div className="space-y-1">
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
              <input
                type="radio"
                name="pregnancyStatus"
                checked={pregnancyStatus === 'no'}
                onChange={() => {
                  setPregnancyStatus('no');
                  setDeliveryDate('');
                }}
                className="h-4 w-4"
              />
              <span>No</span>
            </label>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
              <input
                type="radio"
                name="pregnancyStatus"
                checked={pregnancyStatus === 'pregnant_or_breastfeeding'}
                onChange={() => {
                  setPregnancyStatus('pregnant_or_breastfeeding');
                  setDeliveryDate('');
                }}
                className="h-4 w-4"
              />
              <span>Yes, currently pregnant or breastfeeding</span>
            </label>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
              <input
                type="radio"
                name="pregnancyStatus"
                checked={pregnancyStatus === 'delivery_or_miscarriage'}
                onChange={() => setPregnancyStatus('delivery_or_miscarriage')}
                className="h-4 w-4"
              />
              <span>Yes, delivered or miscarried in the last 12 months</span>
            </label>
          </div>
          {pregnancyStatus === 'delivery_or_miscarriage' ? (
            <div>
              <label
                htmlFor="deliveryDate"
                className="block text-xs text-gray-700"
              >
                Date of delivery or miscarriage *
              </label>
              <input
                id="deliveryDate"
                type="date"
                max={todayIso}
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className={inputClass}
              />
            </div>
          ) : null}
        </fieldset>
      ) : null}

      {/* Q9 (or 8 for non-female): Permanent medical conditions */}
      <fieldset className="space-y-2 border-t border-gray-200 pt-3">
        <legend className="text-sm font-medium text-[#1F2937]">
          {sex === 'female' ? '9' : '8'}. Do you have heart disease, epilepsy,
          cancer, insulin-dependent diabetes, a bleeding disorder, HIV, or
          hepatitis B/C? *
        </legend>
        <div className="flex gap-6">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name="chronicCondition"
              checked={chronicCondition === 'no'}
              onChange={() => setChronicCondition('no')}
              className="h-4 w-4"
            />
            <span>No</span>
          </label>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name="chronicCondition"
              checked={chronicCondition === 'yes'}
              onChange={() => setChronicCondition('yes')}
              className="h-4 w-4"
            />
            <span>Yes</span>
          </label>
        </div>
      </fieldset>

      <div className="border-t border-gray-200 pt-4">
        <button
          type="submit"
          className="min-h-[44px] w-full cursor-pointer rounded-[4px] bg-[#B3261E] px-5 py-2 text-sm font-medium text-white hover:bg-[#8F1D17] md:w-auto"
        >
          Check eligibility &amp; continue
        </button>
      </div>
    </form>
  );
}
