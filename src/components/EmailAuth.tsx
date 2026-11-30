'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Mail, ArrowRight, Loader2, Sparkles, X, User } from 'lucide-react';
import { useToast } from './Toast';

interface EmailAuthProps {
  onOtpSent: (email: string, retryAfter: number) => void;
}

const STORAGE_KEY = 'authpulse_device_emails';

export default function EmailAuth({ onOtpSent }: EmailAuthProps) {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [deviceEmails, setDeviceEmails] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  // Load saved device emails from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setDeviceEmails(parsed);
        }
      }
    } catch {
      // Ignore if localStorage unavailable
    }
  }, []);

  // Close suggestions on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const saveEmailToDeviceHistory = (emailToSave: string) => {
    try {
      const clean = emailToSave.trim().toLowerCase();
      const updated = [clean, ...deviceEmails.filter((e) => e !== clean)].slice(0, 5);
      setDeviceEmails(updated);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore
    }
  };

  const removeDeviceEmail = (e: React.MouseEvent, emailToRemove: string) => {
    e.stopPropagation();
    try {
      const updated = deviceEmails.filter((item) => item !== emailToRemove);
      setDeviceEmails(updated);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore
    }
  };

  const filteredSuggestions = deviceEmails.filter(
    (item) => item.toLowerCase().includes(email.toLowerCase()) && item.toLowerCase() !== email.toLowerCase()
  );

  const handleSelectSuggestion = (selected: string) => {
    setEmail(selected);
    setShowSuggestions(false);
    inputRef.current?.focus();
  };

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
    setShowSuggestions(false);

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

      // Save to device email history for auto-suggestions
      saveEmailToDeviceHistory(cleanEmail);

      toast({
        type: 'success',
        title: 'Verification Code Dispatched',
        message: `A 6-digit OTP has been sent to ${cleanEmail}. Please check your inbox (and Spam/Junk folder).`,
        duration: 6000,
      });

      onOtpSent(cleanEmail, data.retryAfter || 30);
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
    <form onSubmit={handleSendOtp} className="space-y-4" autoComplete="on">
      <div className="relative" ref={containerRef}>
        <div className="flex items-center justify-between mb-2">
          <label
            htmlFor="email-input"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
          >
            Email or Gmail Address
          </label>

          {deviceEmails.length > 0 && !showSuggestions && (
            <button
              type="button"
              onClick={() => setShowSuggestions(true)}
              className="text-[11px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 transition-colors"
            >
              <Sparkles className="w-3 h-3" />
              <span>Suggested Accounts ({deviceEmails.length})</span>
            </button>
          )}
        </div>

        {/* Email Input Field */}
        <div className="relative flex items-center rounded-xl bg-slate-900/80 border border-slate-700/80 hover:border-slate-600 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all shadow-inner">
          <div className="pl-3.5 text-slate-400">
            <Mail className="w-5 h-5 text-slate-400" />
          </div>

          <input
            ref={inputRef}
            id="email-input"
            name="email"
            type="email"
            placeholder="you@gmail.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setShowSuggestions(true);
            }}
            onFocus={() => setShowSuggestions(true)}
            disabled={isLoading}
            autoComplete="email username"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            list="device-email-suggestions"
            className="w-full bg-transparent px-3 py-3.5 text-sm sm:text-base text-white placeholder-slate-500 outline-none font-medium"
          />

          {email && !isLoading && (
            <button
              type="button"
              onClick={() => {
                setEmail('');
                inputRef.current?.focus();
              }}
              className="pr-3 text-slate-400 hover:text-slate-200 transition-colors"
              title="Clear input"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Native HTML5 datalist for browser credential engines */}
        <datalist id="device-email-suggestions">
          {deviceEmails.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>

        {/* Device Google/Email Accounts Suggestion Dropdown */}
        {showSuggestions && (filteredSuggestions.length > 0 || (email === '' && deviceEmails.length > 0)) && (
          <div className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-slate-900/95 border border-slate-700/90 rounded-xl shadow-2xl backdrop-blur-xl overflow-hidden py-1 animate-fadeIn">
            <div className="px-3 py-1.5 text-[10px] uppercase font-bold tracking-wider text-slate-400 border-b border-slate-800 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <User className="w-3 h-3 text-indigo-400" />
                Accounts on this device
              </span>
              <span className="text-[9px] text-slate-400">Click to autofill</span>
            </div>

            <div className="max-h-48 overflow-y-auto">
              {(email === '' ? deviceEmails : filteredSuggestions).map((item) => (
                <div
                  key={item}
                  onClick={() => handleSelectSuggestion(item)}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs text-left text-slate-200 hover:bg-indigo-950/50 hover:text-white cursor-pointer transition-colors border-b border-slate-800/40 last:border-0 group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-6 h-6 rounded-full bg-indigo-600/20 text-indigo-400 flex items-center justify-center text-[10px] font-bold border border-indigo-500/30 shrink-0">
                      {item[0].toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="font-medium truncate text-white">{item}</div>
                      <div className="text-[10px] text-slate-400">
                        {item.endsWith('@gmail.com') ? 'Google / Gmail Account' : 'Email Address'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => removeDeviceEmail(e, item)}
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-400 rounded transition-all"
                    title="Remove suggestion"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <p className="mt-1.5 text-[11px] text-slate-400">
          We&apos;ll send a passwordless 6-digit verification code to your email inbox.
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
            <span>Sending OTP to Gmail...</span>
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
