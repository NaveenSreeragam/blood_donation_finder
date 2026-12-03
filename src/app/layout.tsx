import type { Metadata, Viewport } from 'next';
import { Header } from '@/components/Header';
import { ForegroundPushBanner } from '@/components/ForegroundPushBanner';
import './globals.css';

export const metadata: Metadata = {
  title: 'JEEVA-B - Joint Effort for Emergency Voluntary Assistance',
  description:
    'Joint Effort for Emergency Voluntary Assistance — NSS blood donor registry and emergency requirement alerts.',
  manifest: '/manifest.json',
  icons: {
    icon: '/icons/icon-192.png',
    apple: '/icons/icon-192.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'JEEVA-B',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#B3261E',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-[#1F2937] antialiased">
        <Header />
        <ForegroundPushBanner />
        <main className="mx-auto w-full max-w-4xl px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
