import { NextResponse } from 'next/server';

const SESSION_COOKIE_NAME = 'auth_token';
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 days

function getSharedCookieOptions() {
  const domain = process.env.COOKIE_DOMAIN?.trim();
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    ...(domain ? { domain } : {}),
  };
}

export function setSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    ...getSharedCookieOptions(),
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    ...getSharedCookieOptions(),
    expires: new Date(0),
    maxAge: 0,
  });
}

/**
 * Validate redirect targets against relative paths or an explicit origin allowlist
 * (ALLOWED_REDIRECT_ORIGINS=https://learn.example.com,https://edu.vercel.app)
 * to prevent Open Redirect vulnerabilities.
 */
export function resolveSafeRedirectUrl(rawTarget: string | null | undefined, requestOrigin: string): string {
  if (!rawTarget) return '/';
  const trimmed = rawTarget.trim();
  if (!trimmed) return '/';

  // Allow safe internal paths like /dashboard or /courses/1 (reject //evil.com)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.startsWith('/\\')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '/';
    }

    if (parsed.origin === requestOrigin) {
      return parsed.toString();
    }

    const allowedOrigins = (process.env.ALLOWED_REDIRECT_ORIGINS || '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);

    if (allowedOrigins.includes(parsed.origin)) {
      return parsed.toString();
    }
  } catch {
    return '/';
  }

  return '/';
}
