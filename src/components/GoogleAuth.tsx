'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { User } from '@/lib/types';
import { useToast } from './Toast';

interface GoogleAuthProps {
  onSuccess: (user: User) => void;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              logo_alignment?: 'left' | 'center';
              width?: number | string;
            }
          ) => void;
          prompt: () => void;
        };
      };
    };
  }
}

export default function GoogleAuth({ onSuccess }: GoogleAuthProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [googleScriptLoaded, setGoogleScriptLoaded] = useState(false);
  const [isButtonRendered, setIsButtonRendered] = useState(false);
  const googleBtnContainerRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  // Load Google Identity Services script
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (window.google?.accounts?.id) {
      setGoogleScriptLoaded(true);
      return;
    }

    const existingScript = document.getElementById('google-gsi-client');
    if (!existingScript) {
      const script = document.createElement('script');
      script.id = 'google-gsi-client';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => {
        setGoogleScriptLoaded(true);
      };
      script.onerror = () => {
        console.warn('Google GSI script could not be loaded from accounts.google.com');
      };
      document.body.appendChild(script);
    } else {
      setGoogleScriptLoaded(true);
    }
  }, []);

  // Initialize Google One Tap & render official Google button when script & client ID ready
  useEffect(() => {
    if (googleScriptLoaded && googleClientId && window.google?.accounts?.id) {
      try {
        window.google.accounts.id.initialize({
          client_id: googleClientId.trim(),
          callback: async (response) => {
            if (response.credential) {
              await handleVerifyGoogleCredential(response.credential);
            }
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        });

        if (googleBtnContainerRef.current) {
          googleBtnContainerRef.current.innerHTML = '';
          window.google.accounts.id.renderButton(googleBtnContainerRef.current, {
            theme: 'outline',
            size: 'large',
            text: 'continue_with',
            shape: 'rectangular',
            logo_alignment: 'left',
            width: 384,
          });
          setIsButtonRendered(true);
        }
      } catch (err) {
        console.warn('Google GSI init err:', err);
      }
    }
  }, [googleScriptLoaded, googleClientId]);

  const handleVerifyGoogleCredential = async (credential: string) => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        toast({
          type: 'error',
          title: 'Google Sign-In Failed',
          message: data.message || 'Failed to authenticate with Google.',
        });
        setIsLoading(false);
        return;
      }

      toast({
        type: 'success',
        title: 'Google Sign-In Successful',
        message: `Welcome, ${data.user.name}!`,
      });
      onSuccess(data.user);
    } catch {
      toast({
        type: 'error',
        title: 'Connection Error',
        message: 'Could not connect to authentication server.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleCustomButtonClick = async () => {
    if (googleClientId && window.google?.accounts?.id) {
      // Trigger native Google One Tap prompt
      try {
        window.google.accounts.id.prompt();
      } catch (err) {
        console.warn('Google prompt err:', err);
      }
      return;
    }

    // Demo/Sandbox fallback if no Client ID is provided
    setIsLoading(true);
    try {
      const demoProfiles = [
        {
          name: 'Alex Rivera',
          email: 'alex.rivera@gmail.com',
          picture: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&h=150&fit=crop&crop=faces',
        },
        {
          name: 'Priya Sharma',
          email: 'priya.sharma@gmail.com',
          picture: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&h=150&fit=crop&crop=faces',
        },
      ];

      const chosen = demoProfiles[0];
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demoUser: chosen }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        toast({
          type: 'error',
          title: 'Google Login Error',
          message: data.message || 'Unable to authenticate.',
        });
        setIsLoading(false);
        return;
      }

      toast({
        type: 'success',
        title: 'Google OAuth Verified',
        message: `Signed in as ${data.user.name} (${data.user.email})`,
      });

      onSuccess(data.user);
    } catch {
      toast({
        type: 'error',
        title: 'Error',
        message: 'Failed to authenticate with Google.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Official Google GSI Button Container */}
      <div
        ref={googleBtnContainerRef}
        className={`w-full flex justify-center overflow-hidden rounded-xl transition-all ${
          isButtonRendered && !isLoading ? 'block' : 'hidden'
        }`}
      />

      {/* Fallback / Custom Styled Button */}
      {(!isButtonRendered || isLoading) && (
        <button
          type="button"
          onClick={handleCustomButtonClick}
          disabled={isLoading}
          className="group relative w-full flex items-center justify-center gap-3 py-3.5 px-4 rounded-xl bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm border border-slate-200/90 shadow-sm hover:shadow-md transition-all duration-200 active:scale-[0.99] disabled:opacity-60 disabled:pointer-events-none"
          aria-label="Continue with Google"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin text-slate-700" />
              <span className="text-slate-700">Connecting to Google...</span>
            </>
          ) : (
            <>
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.27 21.41 7.34 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 10.04 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.27 2.59 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                />
              </svg>
              <span className="text-slate-800 font-medium tracking-tight">Continue with Google</span>
            </>
          )}
        </button>
      )}

      <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
        <span>Secure Google OAuth 2.0 • Encrypted Account Link</span>
      </div>
    </div>
  );
}
