import type { Metadata } from 'next';
import './globals.css';
import { ToastProvider } from '@/components/Toast';
import DevInspector from '@/components/DevInspector';

export const metadata: Metadata = {
  title: 'AuthPulse | Modern Passwordless Authentication',
  description:
    'Secure, passwordless authentication with Phone OTP, Email OTP, and Google OAuth 2.0.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased selection:bg-indigo-500/30 selection:text-indigo-200">
        <ToastProvider>
          {children}
          <DevInspector />
        </ToastProvider>
      </body>
    </html>
  );
}
