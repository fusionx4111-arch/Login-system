'use client';

import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import {
  LogOut,
  ShieldCheck,
  Smartphone,
  Mail,
  User as UserIcon,
  Calendar,
  Lock,
  Activity,
  Award,
} from 'lucide-react';
import { User } from '@/lib/types';
import { useToast } from './Toast';

interface DashboardProps {
  user: User;
  onLogout: () => void;
}

export default function Dashboard({ user, onLogout }: DashboardProps) {
  const { toast } = useToast();

  useEffect(() => {
    // Confetti celebration on login
    try {
      confetti({
        particleCount: 60,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#6366f1', '#4f46e5', '#38bdf8', '#10b981'],
      });
    } catch {
      // Ignore if confetti not supported
    }
  }, []);

  const handleLogoutClick = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      toast({
        type: 'info',
        title: 'Logged Out',
        message: 'You have been safely signed out of your session.',
      });
      onLogout();
    } catch {
      onLogout();
    }
  };

  const formattedDate = new Date(user.createdAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="w-full max-w-4xl mx-auto p-4 sm:p-6 animate-fadeIn">
      {/* Top Bar */}
      <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-indigo-400 flex items-center justify-center shadow-lg shadow-indigo-600/30 text-white font-bold text-lg">
            ✦
          </div>
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
              AuthPulse Dashboard
              <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-950/70 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                Active Session
              </span>
            </h1>
            <p className="text-xs text-slate-400">Secure Passwordless Authentication System</p>
          </div>
        </div>

        <button
          onClick={handleLogoutClick}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900/90 border border-slate-700/80 hover:border-rose-500/50 hover:bg-rose-950/30 text-slate-300 hover:text-rose-300 text-xs font-semibold transition-all duration-200 shadow-sm"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </header>

      {/* Main Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
        {/* User Profile Card */}
        <div className="md:col-span-1 rounded-2xl bg-slate-900/80 border border-slate-800 p-6 flex flex-col items-center text-center backdrop-blur-xl shadow-xl">
          <div className="relative mb-4">
            {user.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.avatar}
                alt={user.name || 'User Avatar'}
                className="w-20 h-20 rounded-full border-2 border-indigo-500 shadow-lg shadow-indigo-500/20 object-cover"
              />
            ) : (
              <div className="w-20 h-20 rounded-full bg-indigo-600/30 border-2 border-indigo-500 flex items-center justify-center text-indigo-300 text-2xl font-bold">
                {user.name ? user.name[0].toUpperCase() : 'U'}
              </div>
            )}
            <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-emerald-500 border-2 border-slate-900 flex items-center justify-center text-white">
              <ShieldCheck className="w-3.5 h-3.5" />
            </div>
          </div>

          <h2 className="text-lg font-bold text-white tracking-tight">{user.name || 'Authenticated User'}</h2>

          {user.email && (
            <p className="text-xs text-slate-400 font-mono mt-0.5 break-all">{user.email}</p>
          )}

          {user.phone && (
            <p className="text-xs text-slate-400 font-mono mt-0.5">{user.phone}</p>
          )}

          {/* Auth Method Badge */}
          <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-950/80 border border-indigo-500/40 text-indigo-300">
            {user.authMethod === 'phone' && (
              <>
                <Smartphone className="w-3.5 h-3.5" />
                <span>Verified via Phone OTP</span>
              </>
            )}
            {user.authMethod === 'email' && (
              <>
                <Mail className="w-3.5 h-3.5" />
                <span>Verified via Email OTP</span>
              </>
            )}
            {user.authMethod === 'google' && (
              <>
                <Award className="w-3.5 h-3.5" />
                <span>Verified via Google OAuth</span>
              </>
            )}
          </div>

          <div className="w-full mt-6 pt-4 border-t border-slate-800 text-left space-y-2 text-xs">
            <div className="flex items-center justify-between text-slate-400">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-500" />
                Joined
              </span>
              <span className="text-slate-200 font-medium">{formattedDate}</span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span className="flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                Account ID
              </span>
              <span className="font-mono text-slate-300 text-[11px] truncate max-w-[120px]">
                {user.id}
              </span>
            </div>
          </div>
        </div>

        {/* Security & Authentication Stats */}
        <div className="md:col-span-2 space-y-6">
          {/* Status banner */}
          <div className="rounded-2xl bg-gradient-to-r from-indigo-950/60 to-slate-900/80 border border-indigo-500/30 p-6 backdrop-blur-xl shadow-xl">
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
                <ShieldCheck className="w-6 h-6 text-indigo-400" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Identity Verified & Protected</h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  Your session is protected with an encrypted HMAC-SHA256 one-time token and an HTTP-only JWT
                  session. Account credentials cannot be intercepted in transit.
                </p>
              </div>
            </div>
          </div>

          {/* Feature Highlights Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4">
              <div className="flex items-center gap-2 text-indigo-400 text-sm font-semibold mb-1">
                <Lock className="w-4 h-4" />
                <span>Zero Plaintext OTPs</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                OTPs are hashed with cryptographic salt + pepper before storage. Plain codes are never saved.
              </p>
            </div>

            <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4">
              <div className="flex items-center gap-2 text-indigo-400 text-sm font-semibold mb-1">
                <Activity className="w-4 h-4" />
                <span>Brute-Force Immunity</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Maximum 5 attempts per OTP code with automatic invalidation and 30-second rate-limiting.
              </p>
            </div>

            <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4">
              <div className="flex items-center gap-2 text-indigo-400 text-sm font-semibold mb-1">
                <Smartphone className="w-4 h-4" />
                <span>Multi-Channel Delivery</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Supports SMS Gateway (Twilio / Fast2SMS), Email SMTP (Nodemailer), and Google OAuth 2.0.
              </p>
            </div>

            <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4">
              <div className="flex items-center gap-2 text-indigo-400 text-sm font-semibold mb-1">
                <UserIcon className="w-4 h-4" />
                <span>Seamless Account Linking</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Identical emails across Google OAuth and Email OTP automatically link without duplicate accounts.
              </p>
            </div>
          </div>

          {/* User Details Details Card */}
          <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 text-xs font-mono text-slate-300">
            <div className="text-slate-400 font-sans text-xs font-semibold uppercase tracking-wider mb-2">
              Verified Session Token Data
            </div>
            <pre className="bg-slate-950/70 p-3 rounded-lg overflow-x-auto text-[11px] text-emerald-300 border border-slate-800/80">
              {JSON.stringify(
                {
                  id: user.id,
                  name: user.name,
                  email: user.email || null,
                  phone: user.phone || null,
                  authMethod: user.authMethod,
                  isEmailVerified: user.isEmailVerified,
                  isPhoneVerified: user.isPhoneVerified,
                  lastLoginAt: user.lastLoginAt,
                },
                null,
                2
              )}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
