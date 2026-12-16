import { NextRequest, NextResponse } from 'next/server';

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

export function getSessionTokenFromRequest(req: NextRequest): string | undefined {
  const cookieToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (cookieToken) return cookieToken;

  const authHeader = req.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.substring(7).trim();
  }

  return undefined;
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

export function getDefaultRedirectUrl(): string | null {
  const rawDefault = (
    process.env.DEFAULT_REDIRECT_URL ||
    process.env.PYQPOINT_PROFILE_URL ||
    ''
  ).trim();

  if (!rawDefault) return null;

  if (rawDefault.startsWith('/') && !rawDefault.startsWith('//') && !rawDefault.startsWith('/\\')) {
    return rawDefault === '/' ? null : rawDefault;
  }

  try {
    const parsed = new URL(rawDefault);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }

  return null;
}

function getAllowedRedirectOrigins(): Set<string> {
  const origins = new Set(
    (process.env.ALLOWED_REDIRECT_ORIGINS || '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)
  );

  const defaultUrl = getDefaultRedirectUrl();
  if (defaultUrl && !defaultUrl.startsWith('/')) {
    try {
      origins.add(new URL(defaultUrl).origin);
    } catch {
      // Ignore invalid URL
    }
  }

  return origins;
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

    const allowedOrigins = getAllowedRedirectOrigins();
    if (allowedOrigins.has(parsed.origin)) {
      return parsed.toString();
    }
  } catch {
    return '/';
  }

  return '/';
}

export function resolvePostAuthRedirectUrl(
  rawNext: string | null | undefined,
  requestOrigin: string
): string | null {
  if (rawNext && rawNext.trim()) {
    const resolved = resolveSafeRedirectUrl(rawNext, requestOrigin);
    if (resolved !== '/') {
      return resolved;
    }
  }

  return getDefaultRedirectUrl();
}
