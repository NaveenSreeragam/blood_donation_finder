import { DonorRegistrationForm } from '@/components/DonorRegistrationForm';
import { IosInstallGuide } from '@/components/IosInstallGuide';

export default function RegisterPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-[#1F2937]">
          Blood Donor Registration
        </h1>
        <p className="mt-1 text-sm text-gray-700">
          Register with the NSS unit blood donor list. Your phone number is
          visible only to NSS coordinators and is never shown publicly.
        </p>
      </div>

      <IosInstallGuide>
        <DonorRegistrationForm />
      </IosInstallGuide>
    </div>
  );
}
