'use client';

import React, { useState, useEffect } from 'react';
import { Smartphone, Mail, Sparkles, Shield, Lock, CheckCircle2 } from 'lucide-react';
import PhoneAuth from '@/components/PhoneAuth';
import EmailAuth from '@/components/EmailAuth';
import GoogleAuth from '@/components/GoogleAuth';
import OtpVerification from '@/components/OtpVerification';
import Dashboard from '@/components/Dashboard';
import Modal from '@/components/Modal';
import { User, AuthMethod } from '@/lib/types';

export default function LoginPage() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState<'phone' | 'email'>('phone');

  // OTP Verification state
  const [otpFlow, setOtpFlow] = useState<{
    isActive: boolean;
    type: 'phone' | 'email';
    identifier: string;
    countdown: number;
  } | null>(null);

  // Modals
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    type: 'terms' | 'privacy';
    title: string;
  }>({
    isOpen: false,
    type: 'terms',
    title: 'Terms of Service',
  });

  // Verify active session on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextUrl = params.get('next') || params.get('redirect');

    async function checkSession() {
      try {
        const res = await fetch('/api/auth/me');
        const data = await res.json();
        if (data.success && data.user) {
          if (nextUrl) {
            window.location.assign(`/api/auth/redirect?next=${encodeURIComponent(nextUrl)}`);
            return;
          }
          setCurrentUser(data.user);
        }
      } catch {
        // Not authenticated
      } finally {
        setIsCheckingAuth(false);
      }
    }
    checkSession();
  }, []);

  const handleOtpSent = (
    type: 'phone' | 'email',
    identifier: string,
    retryAfter: number
  ) => {
    setOtpFlow({
      isActive: true,
      type,
      identifier,
      countdown: retryAfter,
    });
  };

  const handleAuthSuccess = (user: User) => {
    setOtpFlow(null);
    const params = new URLSearchParams(window.location.search);
    const nextUrl = params.get('next') || params.get('redirect');
    if (nextUrl) {
      window.location.assign(`/api/auth/redirect?next=${encodeURIComponent(nextUrl)}`);
      return;
    }
    setCurrentUser(user);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setOtpFlow(null);
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-500 to-indigo-700 animate-pulse flex items-center justify-center text-white font-bold text-lg shadow-lg shadow-indigo-500/30">
            ✦
          </div>
          <p className="text-xs text-slate-400 font-medium">Securing session...</p>
        </div>
      </div>
    );
  }

  // If already authenticated, show the post-login Dashboard
  if (currentUser) {
    return (
      <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-black text-slate-100 flex flex-col justify-center p-4">
        <Dashboard user={currentUser} onLogout={handleLogout} />
      </main>
    );
  }

  return (
    <main className="min-h-screen w-full relative flex flex-col justify-between items-center py-8 px-4 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-950/40 via-slate-950 to-black overflow-hidden">
      {/* Background Decorative Ambient Glow */}
      <div
        className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[550px] bg-gradient-to-tr from-indigo-600/15 via-purple-600/10 to-blue-500/10 blur-[130px] rounded-full pointer-events-none"
        aria-hidden="true"
      />
      <div
        className="absolute bottom-10 right-10 w-[300px] h-[300px] bg-emerald-500/5 blur-[100px] rounded-full pointer-events-none"
        aria-hidden="true"
      />

      {/* Top Header Logo */}
      <div className="relative z-10 flex items-center gap-2 pt-2 sm:pt-4">
        <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-500 via-indigo-600 to-indigo-700 flex items-center justify-center text-white shadow-md shadow-indigo-500/30 font-bold text-sm">
          ✦
        </div>
        <span className="font-extrabold text-lg text-white tracking-tight">
          Auth<span className="text-indigo-400">Pulse</span>
        </span>
      </div>

      {/* Main Centered Authentication Card */}
      <div className="relative z-10 w-full max-w-md my-auto">
        <div className="relative rounded-3xl bg-slate-900/85 backdrop-blur-2xl border border-slate-800/90 shadow-2xl p-6 sm:p-8 transition-all duration-300">
          {/* Card Ambient Glow Line */}
          <div className="absolute inset-x-8 top-0 h-[1px] bg-gradient-to-r from-transparent via-indigo-500/50 to-transparent" />

          {!otpFlow?.isActive ? (
            /* Login Form View */
            <div className="space-y-6">
              {/* Header */}
              <div className="text-center space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-indigo-950/80 border border-indigo-500/30 text-indigo-300 mb-1">
                  <Sparkles className="w-3 h-3 text-indigo-400" />
                  <span>Passwordless Experience</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                  Welcome Back!
                </h1>
                <p className="text-xs sm:text-sm text-slate-400">
                  Sign in to continue to your account.
                </p>
              </div>

              {/* Quick Google Sign In */}
              <div>
                <GoogleAuth onSuccess={handleAuthSuccess} />
              </div>

              {/* Divider */}
              <div className="relative flex items-center justify-center">
                <div className="w-full border-t border-slate-800/90" />
                <span className="absolute px-3 bg-slate-900/90 text-[11px] uppercase tracking-wider font-semibold text-slate-400 select-none">
                  Or continue with OTP
                </span>
              </div>

              {/* Segmented Tabs (Phone / Email) */}
              <div className="grid grid-cols-2 p-1 bg-slate-950/70 border border-slate-800/80 rounded-xl">
                <button
                  type="button"
                  onClick={() => setActiveTab('phone')}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition-all duration-200 ${
                    activeTab === 'phone'
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Phone Number</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('email')}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition-all duration-200 ${
                    activeTab === 'email'
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Mail className="w-4 h-4" />
                  <span>Email Address</span>
                </button>
              </div>

              {/* Tab Form Content */}
              <div>
                {activeTab === 'phone' ? (
                  <PhoneAuth
                    onOtpSent={(phone, retryAfter) =>
                      handleOtpSent('phone', phone, retryAfter)
                    }
                  />
                ) : (
                  <EmailAuth
                    onOtpSent={(email, retryAfter) =>
                      handleOtpSent('email', email, retryAfter)
                    }
                  />
                )}
              </div>

              {/* Trust & Security Badges */}
              <div className="pt-2 border-t border-slate-800/70 flex items-center justify-center gap-4 text-[11px] text-slate-400">
                <span className="flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5 text-emerald-400" />
                  Brute-Force Protected
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-indigo-400" />
                  5-Min Expiry
                </span>
              </div>
            </div>
          ) : (
            /* Dedicated 6-Digit OTP Verification Screen */
            <OtpVerification
              type={otpFlow.type}
              identifier={otpFlow.identifier}
              initialCountdown={otpFlow.countdown}
              onBack={() => setOtpFlow(null)}
              onSuccess={handleAuthSuccess}
            />
          )}
        </div>

        {/* Footer Legal Links */}
        <div className="mt-6 text-center text-xs text-slate-400 space-x-2">
          <span>By signing in, you agree to our</span>
          <button
            type="button"
            onClick={() =>
              setModalState({
                isOpen: true,
                type: 'terms',
                title: 'Terms & Conditions',
              })
            }
            className="text-indigo-400 hover:text-indigo-300 underline underline-offset-2"
          >
            Terms & Conditions
          </button>
          <span>and</span>
          <button
            type="button"
            onClick={() =>
              setModalState({
                isOpen: true,
                type: 'privacy',
                title: 'Privacy Policy',
              })
            }
            className="text-indigo-400 hover:text-indigo-300 underline underline-offset-2"
          >
            Privacy Policy
          </button>
        </div>
      </div>

      {/* Bottom Security Note */}
      <div className="relative z-10 text-[11px] text-slate-400 flex items-center gap-1.5 pt-4">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
        <span>Enterprise-Grade HMAC-SHA256 Encrypted Passwordless Authentication</span>
      </div>

      {/* Terms / Privacy Modal */}
      <Modal
        isOpen={modalState.isOpen}
        onClose={() => setModalState((prev) => ({ ...prev, isOpen: false }))}
        title={modalState.title}
        type={modalState.type}
      />
    </main>
  );
}
