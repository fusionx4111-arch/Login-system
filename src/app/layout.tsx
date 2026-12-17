import type { Metadata } from 'next';
import './globals.css';
import { ToastProvider } from '@/components/Toast';

export const metadata: Metadata = {
  title: 'PYQPoint | Sign in',
  description:
    'Sign in to PYQPoint with Google, email, or phone.',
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
        </ToastProvider>
      </body>
    </html>
  );
}
