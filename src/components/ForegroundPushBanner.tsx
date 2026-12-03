'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { subscribeForegroundPush } from '@/lib/push/fcm-client';

/**
 * Global foreground push listener mounted in RootLayout so blood alerts are
 * visible on EVERY page when the app is open, and also trigger a system
 * notification via the active Service Worker when permission is granted.
 */
export function ForegroundPushBanner() {
  const [alert, setAlert] = useState<{
    title: string;
    body: string;
    url?: string;
  } | null>(null);

  useEffect(() => {
    let unsubscribe = () => {};

    subscribeForegroundPush((msg) => {
      setAlert({ title: msg.title, body: msg.body, url: msg.url });

      // Also show a system notification via Service Worker if permitted
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted' &&
        'serviceWorker' in navigator
      ) {
        navigator.serviceWorker.ready
          .then((reg) =>
            reg.showNotification(msg.title, {
              body: msg.body,
              icon: '/icons/icon-192.png',
              badge: '/icons/icon-192.png',
              data: { url: msg.url || '/register' },
              requireInteraction: true,
            })
          )
          .catch(() => {
            // Non-blocking
          });
      }
    }).then((unsub) => {
      unsubscribe = unsub;
    });

    return () => unsubscribe();
  }, []);

  if (!alert) return null;

  return (
    <div
      role="alert"
      className="mx-auto mt-3 w-full max-w-4xl px-4"
    >
      <div className="rounded-[4px] border-2 border-[#B3261E] bg-white p-3 text-sm text-[#1F2937]">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-bold text-[#B3261E]">{alert.title}</p>
            <p className="mt-1">{alert.body}</p>
          </div>
          <button
            type="button"
            onClick={() => setAlert(null)}
            className="min-h-[36px] cursor-pointer rounded-[4px] border border-gray-400 bg-white px-2 py-1 text-xs text-[#1F2937] hover:bg-gray-100"
          >
            Dismiss
          </button>
        </div>

        {alert.url && alert.url !== '/register' ? (
          <div className="mt-2">
            <Link
              href={alert.url}
              onClick={() => setAlert(null)}
              className="inline-flex min-h-[44px] items-center rounded-[4px] bg-[#B3261E] px-4 py-2 text-xs font-medium text-white no-underline hover:bg-[#8F1D17]"
            >
              Open requirement &amp; respond
            </Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}
