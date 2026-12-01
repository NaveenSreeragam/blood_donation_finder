'use client';

import { useEffect, useState } from 'react';

interface IosInstallGuideProps {
  children: React.ReactNode;
}

/**
 * On iPhone/iPad Safari (not in standalone Home Screen mode), Safari and the
 * installed Home Screen web app do NOT share localStorage or push permissions.
 * Show the install guide BEFORE the registration form so donors register inside
 * the installed app.
 */
export function IosInstallGuide({ children }: IosInstallGuideProps) {
  const [isIosBrowser, setIsIosBrowser] = useState(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const ua = window.navigator.userAgent || '';
    const isIosDevice =
      /iPhone|iPad|iPod/i.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean(
        (window.navigator as Navigator & { standalone?: boolean }).standalone
      );

    setIsIosBrowser(isIosDevice && !isStandalone);
    setChecked(true);
  }, []);

  if (!checked) {
    return (
      <p className="py-4 text-sm text-gray-600">Loading registration form...</p>
    );
  }

  if (isIosBrowser) {
    return (
      <section
        aria-labelledby="ios-install-heading"
        className="rounded-[4px] border border-gray-300 bg-white p-4"
      >
        <h2
          id="ios-install-heading"
          className="text-base font-bold text-[#1F2937]"
        >
          Install this app on your iPhone before registering
        </h2>
        <p className="mt-2 text-sm text-gray-700">
          On iPhone, blood donation alerts only work when CampusBlood is opened
          from your Home Screen. Safari and the Home Screen app do not share
          saved data, so please install the app first and then register inside
          it.
        </p>

        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-[#1F2937]">
          <li>
            Tap the <strong>Share</strong> button at the bottom of Safari.
          </li>
          <li>
            Scroll down and tap <strong>Add to Home Screen</strong>.
          </li>
          <li>
            Tap <strong>Add</strong> in the top-right corner.
          </li>
          <li>
            Close Safari, open <strong>CampusBlood</strong> from your Home
            Screen, and complete your registration there.
          </li>
        </ol>

        <p className="mt-4 border-t border-gray-200 pt-3 text-xs text-gray-600">
          Requires iOS 16.4 or later for push alerts.
        </p>
      </section>
    );
  }

  return <>{children}</>;
}
