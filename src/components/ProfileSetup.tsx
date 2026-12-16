'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  AtSign,
  BookOpen,
  CheckCircle2,
  Loader2,
  LogOut,
  Target,
  User as UserIcon,
  AlertCircle,
  ArrowRight,
  FileText,
} from 'lucide-react';
import { User } from '@/lib/types';
import { normalizeUsername, validateUsername } from '@/lib/profile';
import { useToast } from './Toast';

interface ProfileSetupProps {
  user: User;
  onComplete: (user: User, hasDefaultRedirect?: boolean) => void;
  onLogout: () => void;
}

type UsernameStatus = 'idle' | 'checking' | 'available' | 'unavailable' | 'invalid';

export default function ProfileSetup({ user, onComplete, onLogout }: ProfileSetupProps) {
  const { toast } = useToast();
  const [name, setName] = useState(user.name || '');
  const [username, setUsername] = useState('');
  const [course, setCourse] = useState(user.course || '');
  const [examTarget, setExamTarget] = useState(user.examTarget || '');
  const [bio, setBio] = useState(user.bio || '');
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>('idle');
  const [usernameMessage, setUsernameMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const checkCounterRef = useRef(0);

  useEffect(() => {
    const raw = username.trim();
    if (!raw) {
      setUsernameStatus('idle');
      setUsernameMessage('');
      return;
    }

    const clientCheck = validateUsername(raw);
    if (!clientCheck.valid) {
      setUsernameStatus('invalid');
      setUsernameMessage(clientCheck.error || 'Invalid username.');
      return;
    }

    const requestId = ++checkCounterRef.current;
    setUsernameStatus('checking');
    setUsernameMessage('Checking availability...');

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/auth/check-username?username=${encodeURIComponent(clientCheck.normalized)}`
        );
        const data = await res.json();
        if (requestId !== checkCounterRef.current) return;

        if (data.success && data.available) {
          setUsernameStatus('available');
          setUsernameMessage(`@${data.normalized} is available`);
        } else {
          setUsernameStatus('unavailable');
          setUsernameMessage(data.message || 'This username is already taken.');
        }
      } catch {
        if (requestId !== checkCounterRef.current) return;
        setUsernameStatus('idle');
        setUsernameMessage('');
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [username]);

  const handleUsernameChange = (value: string) => {
    const cleaned = value.toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9_]/g, '');
    setUsername(cleaned.slice(0, 24));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleanName = name.trim();
    if (cleanName.length < 2) {
      toast({
        type: 'error',
        title: 'Full Name Required',
        message: 'Please enter your name (at least 2 characters).',
      });
      return;
    }

    const usernameCheck = validateUsername(username);
    if (!usernameCheck.valid) {
      setUsernameStatus('invalid');
      setUsernameMessage(usernameCheck.error || 'Please choose a valid username.');
      return;
    }

    if (usernameStatus === 'unavailable') {
      toast({
        type: 'error',
        title: 'Username Taken',
        message: 'Please choose a different unique username.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          username: normalizeUsername(username),
          course: course.trim(),
          examTarget: examTarget.trim(),
          bio: bio.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        if (data.code === 'USERNAME_TAKEN') {
          setUsernameStatus('unavailable');
          setUsernameMessage(data.message || 'This username is already taken.');
        }
        toast({
          type: 'error',
          title: 'Could Not Save Profile',
          message: data.message || 'Please check your details and try again.',
        });
        setIsSubmitting(false);
        return;
      }

      toast({
        type: 'success',
        title: 'Profile Created',
        message: `Welcome @${data.user.username}! Redirecting to PyqPoint...`,
      });
      onComplete(data.user, Boolean(data.hasDefaultRedirect));
    } catch {
      toast({
        type: 'error',
        title: 'Network Error',
        message: 'Could not connect to server while saving your profile.',
      });
      setIsSubmitting(false);
    }
  };

  const handleSwitchAccount = async () => {
    setIsLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setIsLoggingOut(false);
      onLogout();
    }
  };

  const canSubmit =
    !isSubmitting &&
    name.trim().length >= 2 &&
    usernameStatus !== 'checking' &&
    usernameStatus !== 'invalid' &&
    usernameStatus !== 'unavailable' &&
    username.trim().length >= 3;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Verified Account Header */}
      <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-800/90">
        <div className="flex items-center gap-3 min-w-0">
          {user.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={user.avatar}
              alt={user.name || 'Account avatar'}
              className="w-10 h-10 rounded-full border border-indigo-500/60 object-cover shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-indigo-600/30 border border-indigo-500/50 flex items-center justify-center text-indigo-300 font-bold shrink-0">
              {(user.email || user.phone || 'U')[0].toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-emerald-400">Account Verified</p>
            <p className="text-xs text-slate-300 font-mono truncate">
              {user.email || user.phone}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSwitchAccount}
          disabled={isLoggingOut || isSubmitting}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-700/80 hover:border-slate-500 text-[11px] font-medium text-slate-300 hover:text-white transition-colors shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Switch</span>
        </button>
      </div>

      {/* Title */}
      <div className="space-y-1">
        <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
          Create Your PyqPoint Profile
        </h1>
        <p className="text-xs text-slate-400">
          Choose a unique username and add your details to finish setting up your account.
        </p>
      </div>

      {/* Profile Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Full Name */}
        <div>
          <label
            htmlFor="profile-name"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
          >
            Full Name <span className="text-rose-400">*</span>
          </label>
          <div className="relative flex items-center rounded-xl bg-slate-950/70 border border-slate-700/80 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all">
            <UserIcon className="w-4 h-4 text-slate-400 ml-3.5 shrink-0" />
            <input
              id="profile-name"
              type="text"
              required
              maxLength={80}
              placeholder="Enter your full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isSubmitting}
              className="w-full bg-transparent px-3 py-3 text-sm text-white placeholder-slate-500 outline-none"
            />
          </div>
        </div>

        {/* Unique Username */}
        <div>
          <label
            htmlFor="profile-username"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
          >
            Unique Username <span className="text-rose-400">*</span>
          </label>
          <div
            className={`relative flex items-center rounded-xl bg-slate-950/70 border transition-all ${
              usernameStatus === 'available'
                ? 'border-emerald-500/70 focus-within:ring-2 focus-within:ring-emerald-500/20'
                : usernameStatus === 'unavailable' || usernameStatus === 'invalid'
                  ? 'border-rose-500/70 focus-within:ring-2 focus-within:ring-rose-500/20'
                  : 'border-slate-700/80 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20'
            }`}
          >
            <AtSign className="w-4 h-4 text-slate-400 ml-3.5 shrink-0" />
            <input
              id="profile-username"
              type="text"
              required
              maxLength={24}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="e.g. aarav_sharma"
              value={username}
              onChange={(e) => handleUsernameChange(e.target.value)}
              disabled={isSubmitting}
              className="w-full bg-transparent px-2.5 py-3 text-sm text-white placeholder-slate-500 outline-none font-mono"
            />
            <div className="pr-3.5 shrink-0">
              {usernameStatus === 'checking' && (
                <Loader2 className="w-4 h-4 text-indigo-400 animate-spin" />
              )}
              {usernameStatus === 'available' && (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              )}
              {(usernameStatus === 'unavailable' || usernameStatus === 'invalid') && (
                <AlertCircle className="w-4 h-4 text-rose-400" />
              )}
            </div>
          </div>
          {usernameMessage ? (
            <p
              className={`mt-1.5 text-[11px] font-medium ${
                usernameStatus === 'available'
                  ? 'text-emerald-400'
                  : usernameStatus === 'checking'
                    ? 'text-slate-400'
                    : 'text-rose-400'
              }`}
            >
              {usernameMessage}
            </p>
          ) : (
            <p className="mt-1.5 text-[11px] text-slate-400">
              3–24 characters using lowercase letters, numbers, or underscores.
            </p>
          )}
        </div>

        {/* Course & Exam Target */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="profile-course"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
            >
              Course / Class
            </label>
            <div className="relative flex items-center rounded-xl bg-slate-950/70 border border-slate-700/80 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all">
              <BookOpen className="w-4 h-4 text-slate-400 ml-3 shrink-0" />
              <input
                id="profile-course"
                type="text"
                maxLength={120}
                placeholder="e.g. B.Tech CSE"
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                disabled={isSubmitting}
                className="w-full bg-transparent px-2.5 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="profile-exam"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
            >
              Exam Target
            </label>
            <div className="relative flex items-center rounded-xl bg-slate-950/70 border border-slate-700/80 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all">
              <Target className="w-4 h-4 text-slate-400 ml-3 shrink-0" />
              <input
                id="profile-exam"
                type="text"
                maxLength={120}
                placeholder="e.g. JEE, GATE, PYQs"
                value={examTarget}
                onChange={(e) => setExamTarget(e.target.value)}
                disabled={isSubmitting}
                className="w-full bg-transparent px-2.5 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 outline-none"
              />
            </div>
          </div>
        </div>

        {/* Bio */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="profile-bio"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Bio
            </label>
            <span className="text-[11px] text-slate-500">{bio.length}/280</span>
          </div>
          <div className="relative flex items-start rounded-xl bg-slate-950/70 border border-slate-700/80 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all">
            <FileText className="w-4 h-4 text-slate-400 ml-3.5 mt-3 shrink-0" />
            <textarea
              id="profile-bio"
              rows={2}
              maxLength={280}
              placeholder="A short note about your academic goals..."
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              disabled={isSubmitting}
              className="w-full bg-transparent px-3 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 outline-none resize-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={!canSubmit}
          className="group w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-gradient-to-r from-indigo-500 via-indigo-600 to-indigo-700 text-white font-semibold text-sm shadow-lg shadow-indigo-600/30 hover:shadow-indigo-600/50 hover:from-indigo-400 hover:to-indigo-600 transition-all duration-200 active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none disabled:shadow-none"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-white" />
              <span>Creating Profile...</span>
            </>
          ) : (
            <>
              <span>Save Profile & Continue</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </>
          )}
        </button>
      </form>
    </div>
  );
}
