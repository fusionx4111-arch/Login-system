import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken } from '@/lib/crypto';
import { createSsoCode } from '@/lib/db';
import { resolveSafeRedirectUrl } from '@/lib/session';

export async function GET(req: NextRequest) {
  const nextParam = req.nextUrl.searchParams.get('next');
  const safeTarget = resolveSafeRedirectUrl(nextParam, req.nextUrl.origin);
  const destination = safeTarget.startsWith('/')
    ? new URL(safeTarget, req.nextUrl.origin)
    : new URL(safeTarget);

  // Same-origin or shared subdomain cookie mode
  const hasSharedCookieDomain = Boolean(process.env.COOKIE_DOMAIN?.trim());
  if (destination.origin === req.nextUrl.origin || hasSharedCookieDomain) {
    return NextResponse.redirect(destination);
  }

  // Cross-origin mode (e.g. two *.vercel.app domains without shared cookies):
  // Verify the logged-in session and issue a 60s single-use code to the target's callback.
  const token = req.cookies.get('auth_token')?.value;
  if (!token) {
    const loginUrl = new URL('/', req.nextUrl.origin);
    if (nextParam) loginUrl.searchParams.set('next', nextParam);
    return NextResponse.redirect(loginUrl);
  }

  const payload = await verifySessionToken(token);
  if (!payload || typeof payload.sub !== 'string') {
    const loginUrl = new URL('/', req.nextUrl.origin);
    if (nextParam) loginUrl.searchParams.set('next', nextParam);
    return NextResponse.redirect(loginUrl);
  }

  if (!process.env.INTERNAL_API_SECRET?.trim()) {
    console.error('INTERNAL_API_SECRET is required for cross-origin SSO code exchange.');
    return NextResponse.redirect(new URL('/', req.nextUrl.origin));
  }

  const code = await createSsoCode(payload.sub, destination.origin);
  const callbackPath = process.env.SSO_CALLBACK_PATH?.trim() || '/api/auth/callback';
  const callbackUrl = new URL(callbackPath, destination.origin);
  callbackUrl.searchParams.set('code', code);
  callbackUrl.searchParams.set('next', `${destination.pathname}${destination.search}`);

  return NextResponse.redirect(callbackUrl);
}
