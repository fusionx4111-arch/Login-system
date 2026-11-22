'use client';

import React, { useState } from 'react';
import { Mail, ArrowRight, Loader2 } from 'lucide-react';
import { useToast } from './Toast';

interface EmailAuthProps {
  onOtpSent: (email: string, retryAfter: number, devOtp?: string) => void;
}

export default function EmailAuth({ onOtpSent }: EmailAuthProps) {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      toast({
        type: 'error',
        title: 'Invalid Email Address',
        message: 'Please enter a valid email address (e.g. name@gmail.com).',
      });
      return;
    }

    setIsLoading(true);

    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'email',
          identifier: cleanEmail,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        toast({
          type: 'error',
          title: 'Failed to Send Email OTP',
          message: data.message || 'Unable to send OTP. Please try again.',
        });
        setIsLoading(false);
        return;
      }

      toast({
        type: 'success',
        title: 'Verification Code Sent',
        message: `A 6-digit OTP has been sent to ${cleanEmail}`,
      });

      onOtpSent(cleanEmail, data.retryAfter || 30, data.devOtp);
    } catch {
      toast({
        type: 'error',
        title: 'Network Error',
        message: 'Could not connect to the server. Please check your network.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSendOtp} className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
          Email or Gmail Address
        </label>
        <div className="relative flex items-center rounded-xl bg-slate-900/80 border border-slate-700/80 hover:border-slate-600 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all shadow-inner">
          <div className="pl-3.5 text-slate-400">
            <Mail className="w-5 h-5 text-slate-400" />
          </div>
          <input
            type="email"
            placeholder="you@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={isLoading}
            className="w-full bg-transparent px-3 py-3.5 text-sm sm:text-base text-white placeholder-slate-500 outline-none font-medium"
            autoComplete="email"
          />
        </div>
        <p className="mt-1.5 text-[11px] text-slate-400">
          We&apos;ll send a passwordless 6-digit verification code to your inbox.
        </p>
      </div>

      <button
        type="submit"
        disabled={isLoading || !email.trim()}
        className="group relative w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-gradient-to-r from-indigo-500 via-indigo-600 to-indigo-700 text-white font-semibold text-sm shadow-lg shadow-indigo-600/30 hover:shadow-indigo-600/50 hover:from-indigo-400 hover:to-indigo-600 transition-all duration-200 active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none disabled:shadow-none"
      >
        {isLoading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-white" />
            <span>Sending OTP to Email...</span>
          </>
        ) : (
          <>
            <span>Send OTP to Email</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </>
        )}
      </button>
    </form>
  );
}
