'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, RefreshCw, Shield, AlertCircle, CheckCircle2, Clock, Sparkles } from 'lucide-react';
import OtpInput from './OtpInput';
import { User } from '@/lib/types';
import { useToast } from './Toast';

interface OtpVerificationProps {
  type: 'phone' | 'email';
  identifier: string;
  initialCountdown?: number;
  initialDevOtp?: string;
  onBack: () => void;
  onSuccess: (user: User) => void;
}

export default function OtpVerification({
  type,
  identifier,
  initialCountdown = 30,
  initialDevOtp,
  onBack,
  onSuccess,
}: OtpVerificationProps) {
  const [otp, setOtp] = useState('');
  const [countdown, setCountdown] = useState(initialCountdown);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);
  const [devOtp, setDevOtp] = useState<string | undefined>(initialDevOtp);
  const { toast } = useToast();

  // 30-second Countdown Timer
  useEffect(() => {
    if (countdown <= 0) return;
    const interval = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [countdown]);

  // Mask identifier for privacy: e.g. +91 987••••210 or j••••e@gmail.com
  const formatMaskedIdentifier = (val: string) => {
    if (type === 'email') {
      const [local, domain] = val.split('@');
      if (!domain) return val;
      const visible = local.length > 2 ? `${local[0]}••••${local.slice(-1)}` : `${local[0]}••••`;
      return `${visible}@${domain}`;
    } else {
      // Phone
      if (val.length < 8) return val;
      const prefix = val.slice(0, 5);
      const suffix = val.slice(-3);
      return `${prefix} •••• ${suffix}`;
    }
  };

  const handleVerify = useCallback(
    async (codeToVerify?: string) => {
      const targetOtp = (codeToVerify || otp).trim();

      if (targetOtp.length !== 6) {
        setErrorMessage('Please enter all 6 digits of the verification code.');
        return;
      }

      setErrorMessage('');
      setIsVerifying(true);

      try {
        const res = await fetch('/api/auth/verify-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type,
            identifier,
            otp: targetOtp,
          }),
        });

        const data = await res.json();

        if (!res.ok || !data.success) {
          setErrorMessage(data.message || 'Invalid verification code.');
          if (data.remainingAttempts !== undefined) {
            setRemainingAttempts(data.remainingAttempts);
          }
          toast({
            type: 'error',
            title: 'Verification Failed',
            message: data.message || 'Invalid OTP code.',
          });
          setIsVerifying(false);
          return;
        }

        toast({
          type: 'success',
          title: 'Authentication Successful',
          message: 'Welcome back! Redirecting to your dashboard...',
        });

        onSuccess(data.user);
      } catch {
        setErrorMessage('Failed to connect to verification server. Please try again.');
        toast({
          type: 'error',
          title: 'Network Error',
          message: 'Unable to verify code. Check connection.',
        });
      } finally {
        setIsVerifying(false);
      }
    },
    [otp, type, identifier, onSuccess, toast]
  );

  const handleResendOtp = async () => {
    if (countdown > 0 || isResending) return;

    setIsResending(true);
    setErrorMessage('');
    setOtp('');

    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          identifier,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        toast({
          type: 'error',
          title: 'Resend Failed',
          message: data.message || 'Unable to resend OTP.',
        });
        if (data.retryAfter) {
          setCountdown(data.retryAfter);
        }
        setIsResending(false);
        return;
      }

      setCountdown(30);
      setRemainingAttempts(5);
      if (data.devOtp) {
        setDevOtp(data.devOtp);
      }

      toast({
        type: 'success',
        title: 'New Code Dispatched',
        message: `A fresh 6-digit verification code has been sent.`,
      });
    } catch {
      toast({
        type: 'error',
        title: 'Network Error',
        message: 'Could not request a new code.',
      });
    } finally {
      setIsResending(false);
    }
  };

  const handleQuickFillDevOtp = (code: string) => {
    setOtp(code);
    handleVerify(code);
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Back button & header */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-800">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Change {type === 'phone' ? 'Phone Number' : 'Email'}</span>
        </button>

        <div className="flex items-center gap-1 text-[11px] font-medium text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
          <Shield className="w-3 h-3" />
          <span>256-bit Encrypted</span>
        </div>
      </div>

      {/* Recipient instructions */}
      <div className="text-center space-y-1.5">
        <h3 className="text-lg font-bold text-white tracking-tight">
          Verify your {type === 'phone' ? 'Phone' : 'Email'}
        </h3>
        <p className="text-xs text-slate-400">
          Enter the 6-digit verification code sent to
        </p>
        <div className="inline-block px-3 py-1 bg-slate-800/80 border border-slate-700/80 rounded-lg text-sm font-semibold font-mono text-indigo-300">
          {formatMaskedIdentifier(identifier)}
        </div>
      </div>

      {/* Dev OTP Helper Pill (Convenient for test environments) */}
      {devOtp && (
        <div className="p-2.5 rounded-xl bg-indigo-950/70 border border-indigo-500/40 text-xs text-indigo-200 flex items-center justify-between animate-pulse-subtle">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>
              Test OTP: <strong className="font-mono text-white text-sm tracking-widest">{devOtp}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleQuickFillDevOtp(devOtp)}
            className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg font-semibold text-[11px] transition-colors shadow-sm"
          >
            Auto-Fill & Verify
          </button>
        </div>
      )}

      {/* 6 Individual Inputs */}
      <div className="space-y-3">
        <OtpInput
          value={otp}
          onChange={(newVal) => {
            setOtp(newVal);
            if (errorMessage) setErrorMessage('');
          }}
          onComplete={(code) => handleVerify(code)}
          disabled={isVerifying}
          hasError={Boolean(errorMessage)}
        />

        {/* Error message */}
        {errorMessage && (
          <div className="flex items-center justify-center gap-1.5 text-xs text-rose-400 font-medium bg-rose-950/50 border border-rose-500/30 rounded-lg p-2 animate-shake">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}
      </div>

      {/* Primary Submit Button */}
      <button
        type="button"
        onClick={() => handleVerify()}
        disabled={isVerifying || otp.length !== 6}
        className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-gradient-to-r from-indigo-500 via-indigo-600 to-indigo-700 text-white font-semibold text-sm shadow-lg shadow-indigo-600/30 hover:shadow-indigo-600/50 hover:from-indigo-400 hover:to-indigo-600 transition-all duration-200 active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none disabled:shadow-none"
      >
        {isVerifying ? (
          <>
            <RefreshCw className="w-4 h-4 animate-spin text-white" />
            <span>Validating Passcode...</span>
          </>
        ) : (
          <>
            <CheckCircle2 className="w-4 h-4" />
            <span>Verify & Sign In</span>
          </>
        )}
      </button>

      {/* Resend OTP Section with Countdown */}
      <div className="pt-2 flex flex-col items-center gap-2">
        <div className="text-xs text-slate-400 flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-slate-500" />
          {countdown > 0 ? (
            <span>
              Resend OTP in{' '}
              <strong className="text-indigo-400 font-mono font-bold">
                00:{countdown < 10 ? `0${countdown}` : countdown}
              </strong>
            </span>
          ) : (
            <span className="text-slate-300">Didn&apos;t receive the code?</span>
          )}
        </div>

        <button
          type="button"
          onClick={handleResendOtp}
          disabled={countdown > 0 || isResending}
          className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-all ${
            countdown === 0 && !isResending
              ? 'text-indigo-400 hover:text-indigo-300 hover:bg-indigo-950/60 border border-indigo-500/40 cursor-pointer shadow-sm'
              : 'text-slate-600 cursor-not-allowed opacity-60'
          }`}
        >
          {isResending ? 'Resending Code...' : 'Resend OTP'}
        </button>

        <p className="text-[11px] text-slate-500 text-center mt-1">
          Code expires in <strong>5 minutes</strong>. Maximum 5 verification attempts.
        </p>
      </div>
    </div>
  );
}
