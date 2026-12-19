'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Smartphone, Mail, Sparkles, Shield, Lock, CheckCircle2, LogOut } from 'lucide-react';
import PhoneAuth from '@/components/PhoneAuth';
import EmailAuth from '@/components/EmailAuth';
import GoogleAuth from '@/components/GoogleAuth';
import OtpVerification from '@/components/OtpVerification';
import ProfileSetup from '@/components/ProfileSetup';
import Modal from '@/components/Modal';
import { AuthMode, User } from '@/lib/types';

const redirectErrorMessages: Record<string, string> = {
  redirect_not_configured:
    'Add the PyqPoint website origin to ALLOWED_REDIRECT_ORIGINS on the login server, or set DEFAULT_REDIRECT_URL to an allowed PyqPoint URL.',
  missing_sso_config:
    'Cross-site sign-in needs INTERNAL_API_SECRET configured on both the login server and PyqPoint server.',
};

function getNextQueryParam(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return params.get('next') || params.get('redirect');
}

function getRedirectError(): string | null {
  if (typeof window === 'undefined') return null;
  const error = new URLSearchParams(window.location.search).get('auth_error');
  return error
    ? redirectErrorMessages[error] ||
        'Sign-in could not redirect to PyqPoint. Please check the server configuration.'
    : null;
}

function redirectToDestination(nextUrl: string | null) {
  const target = nextUrl
    ? `/api/auth/redirect?next=${encodeURIComponent(nextUrl)}`
    : '/api/auth/redirect';
  window.location.assign(target);
}

export default function LoginPage() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [hasDefaultRedirect, setHasDefaultRedirect] = useState(false);
  const [activeTab, setActiveTab] = useState<'phone' | 'email'>('phone');
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [logoutError, setLogoutError] = useState('');
  const redirectError = getRedirectError();

  // OTP Verification state
  const [otpFlow, setOtpFlow] = useState<{
    isActive: boolean;
    type: 'phone' | 'email';
    identifier: string;
    countdown: number;
    mode: AuthMode;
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
    const nextUrl = getNextQueryParam();

    async function checkSession() {
      try {
        const res = await fetch('/api/auth/me');
        const data = await res.json();
        const serverHasDefault = Boolean(data.hasDefaultRedirect);
        setHasDefaultRedirect(serverHasDefault);

        if (data.success && data.user) {
          const user = data.user as User;
          if (!user.profileCompleted) {
            setCurrentUser(user);
            return;
          }

          if (nextUrl || serverHasDefault) {
            setIsRedirecting(true);
            redirectToDestination(nextUrl);
            return;
          }

          setCurrentUser(user);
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
    retryAfter: number,
    mode: AuthMode
  ) => {
    setOtpFlow({
      isActive: true,
      type,
      identifier,
      countdown: retryAfter,
      mode,
    });
  };

  const proceedAfterProfileReady = useCallback(
    (user: User, serverHasDefault?: boolean) => {
      const nextUrl = getNextQueryParam();
      const canRedirect = Boolean(nextUrl || serverHasDefault || hasDefaultRedirect);

      if (canRedirect) {
        setIsRedirecting(true);
        redirectToDestination(nextUrl);
        return;
      }

      setCurrentUser(user);
    },
    [hasDefaultRedirect]
  );

  const handleAuthSuccess = (user: User, serverHasDefault?: boolean) => {
    setOtpFlow(null);
    if (serverHasDefault !== undefined) {
      setHasDefaultRedirect(serverHasDefault);
    }

    if (!user.profileCompleted) {
      setCurrentUser(user);
      return;
    }

    proceedAfterProfileReady(user, serverHasDefault);
  };

  const handleProfileComplete = (updatedUser: User, serverHasDefault?: boolean) => {
    if (serverHasDefault !== undefined) {
      setHasDefaultRedirect(serverHasDefault);
    }
    proceedAfterProfileReady(updatedUser, serverHasDefault);
  };

  const handleLogout = async () => {
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) {
        throw new Error('The server could not end your session. Please try again.');
      }
    } catch {
      setLogoutError('Could not sign out. Check your connection and try again.');
      return;
    }
    setLogoutError('');
    setCurrentUser(null);
    setOtpFlow(null);
    setIsRedirecting(false);
  };

  if (isCheckingAuth || isRedirecting) {
    return (
      <div className="auth-loader" role="status" aria-live="polite">
        <div className="auth-loader-logo">
          <img src="/pyq-point-logo.png" alt="" />
        </div>
        <strong>PYQPoint</strong>
        <div className="auth-loader-progress"><span /></div>
        <p>
          {isRedirecting ? 'Redirecting to PyqPoint profile...' : 'Securing session...'}
        </p>
      </div>
    );
  }

  const needsProfileSetup = Boolean(currentUser && !currentUser.profileCompleted);

  return (
    <main className="min-h-screen w-full relative flex flex-col justify-between items-center py-8 px-4 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-950/40 via-slate-950 to-black overflow-hidden">
      {/* Background Decorative Ambient Glow */}
      <div
        className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[550px] bg-gradient-to-tr from-blue-600/20 via-cyan-500/10 to-orange-400/10 blur-[130px] rounded-full pointer-events-none"
        aria-hidden="true"
      />
      <div
        className="absolute bottom-10 right-10 w-[300px] h-[300px] bg-cyan-400/10 blur-[100px] rounded-full pointer-events-none"
        aria-hidden="true"
      />

      {/* Top Header Logo */}
      <div className="relative z-10 flex items-center gap-2 pt-2 sm:pt-4">
        <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shadow-md shadow-blue-500/30">
          <img src="/pyq-point-logo.png" alt="" className="w-9 h-9 object-contain" />
        </div>
        <span className="font-extrabold text-lg text-white tracking-tight">
          PYQ<span className="text-cyan-300">Point</span>
        </span>
      </div>

      {/* Main Centered Authentication / Onboarding Card */}
      <div className="relative z-10 w-full max-w-md my-auto">
        <div className="relative rounded-3xl bg-slate-900/85 backdrop-blur-2xl border border-slate-800/90 shadow-2xl p-6 sm:p-8 transition-all duration-300">
          {/* Card Ambient Glow Line */}
          <div className="absolute inset-x-8 top-0 h-[1px] bg-gradient-to-r from-transparent via-indigo-500/50 to-transparent" />

          {needsProfileSetup && currentUser ? (
            <ProfileSetup
              user={currentUser}
              onComplete={handleProfileComplete}
              onLogout={handleLogout}
            />
          ) : currentUser ? (
            /* Fallback view only when profile is complete AND no redirect target is configured */
            <div className="space-y-5 text-center animate-fadeIn">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-extrabold text-white tracking-tight">
                  Profile Ready (@{currentUser.username})
                </h1>
                {redirectError ? (
                  <p role="alert" className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-left text-xs leading-relaxed text-amber-100">
                    {redirectError}
                  </p>
                ) : (
                  <p className="text-xs text-slate-400 leading-relaxed">
                    You are signed in as <span className="text-slate-200 font-medium">{currentUser.email || currentUser.phone}</span>.
                    Set <code className="text-cyan-300">DEFAULT_REDIRECT_URL</code> in your server environment to automatically redirect to your PyqPoint profile page.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-slate-950/80 border border-slate-700/80 hover:border-rose-500/50 hover:text-rose-300 text-slate-200 text-xs font-semibold transition-all"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out & Switch Account</span>
              </button>
            </div>
          ) : !otpFlow?.isActive ? (
            /* Login Form View */
            <div className="space-y-6">
              <div
                className="grid grid-cols-2 p-1 bg-slate-950/70 border border-slate-800/80 rounded-xl"
                role="tablist"
                aria-label="Choose login or sign up"
              >
                {(['login', 'signup'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    role="tab"
                    aria-selected={authMode === mode}
                    onClick={() => setAuthMode(mode)}
                    className={`py-2.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                      authMode === mode
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {mode === 'login' ? 'Log in' : 'Sign up'}
                  </button>
                ))}
              </div>

              {/* Header */}
              <div className="text-center space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-indigo-950/80 border border-indigo-500/30 text-indigo-300 mb-1">
                  <Sparkles className="w-3 h-3 text-indigo-400" />
                  <span>Passwordless Experience</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                  {authMode === 'login' ? 'Welcome Back!' : 'Create your account'}
                </h1>
                <p className="text-xs sm:text-sm text-slate-400">
                  {authMode === 'login'
                    ? 'Log in to continue to your PyqPoint account.'
                    : 'Sign up for a new PyqPoint account.'}
                </p>
              </div>

              {/* Quick Google Sign In */}
              <div>
                <GoogleAuth mode={authMode} onSuccess={handleAuthSuccess} />
                <p className="mt-2 text-center text-[11px] text-slate-400">
                  Choose a saved Google account or use a different account.
                </p>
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
                    handleOtpSent('phone', phone, retryAfter, authMode)
                    }
                  />
                ) : (
                  <EmailAuth
                    onOtpSent={(email, retryAfter) =>
                    handleOtpSent('email', email, retryAfter, authMode)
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
              mode={otpFlow.mode}
              initialCountdown={otpFlow.countdown}
              onBack={() => setOtpFlow(null)}
              onModeChange={(mode) => {
                setAuthMode(mode);
                setOtpFlow((current) => (current ? { ...current, mode } : current));
              }}
              onSuccess={handleAuthSuccess}
            />
          )}
        </div>

        {/* Footer Legal Links */}
        {!needsProfileSetup && !currentUser && (
          <div className="mt-6 text-center text-xs text-slate-400 space-x-2">
            <span>By continuing, you agree to our</span>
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
        )}
      </div>

      {logoutError && (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-rose-500/30 bg-rose-950/50 p-3 text-center text-xs text-rose-200"
        >
          {logoutError}
        </p>
      )}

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
