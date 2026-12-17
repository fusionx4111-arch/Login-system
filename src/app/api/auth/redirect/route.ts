import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken } from '@/lib/crypto';
import { createSsoCode, getUserById } from '@/lib/db';
import { getSessionTokenFromRequest, resolvePostAuthRedirectUrl } from '@/lib/session';

function buildLoginRedirect(
  origin: string,
  nextParam: string | null,
  authError?: string
): NextResponse {
  const loginUrl = new URL('/', origin);
  if (nextParam) loginUrl.searchParams.set('next', nextParam);
  if (authError) loginUrl.searchParams.set('auth_error', authError);
  return NextResponse.redirect(loginUrl);
}

export async function GET(req: NextRequest) {
  const nextParam = req.nextUrl.searchParams.get('next');
  const safeTarget = resolvePostAuthRedirectUrl(nextParam, req.nextUrl.origin);

  const token = getSessionTokenFromRequest(req);
  if (!token) {
    return buildLoginRedirect(req.nextUrl.origin, nextParam);
  }

  const payload = await verifySessionToken(token);
  if (!payload || typeof payload.sub !== 'string') {
    return buildLoginRedirect(req.nextUrl.origin, nextParam);
  }

  const user = await getUserById(payload.sub);
  if (!user || !user.profileCompleted) {
    return buildLoginRedirect(req.nextUrl.origin, nextParam);
  }

  if (!safeTarget) {
    return buildLoginRedirect(req.nextUrl.origin, null, 'redirect_not_configured');
  }

  const destination = safeTarget.startsWith('/')
    ? new URL(safeTarget, req.nextUrl.origin)
    : new URL(safeTarget);

  // Same-origin or shared subdomain cookie mode
  const hasSharedCookieDomain = Boolean(process.env.COOKIE_DOMAIN?.trim());
  if (destination.origin === req.nextUrl.origin || hasSharedCookieDomain) {
    return NextResponse.redirect(destination);
  }

  // Cross-origin mode (e.g. two *.vercel.app domains without shared cookies):
  // Issue a 60s single-use code to the target's callback.
  if (!process.env.INTERNAL_API_SECRET?.trim()) {
    console.error('INTERNAL_API_SECRET is required for cross-origin SSO code exchange.');
    return buildLoginRedirect(req.nextUrl.origin, null, 'missing_sso_config');
  }

  const code = await createSsoCode(user.id, destination.origin);
  const callbackPath = process.env.SSO_CALLBACK_PATH?.trim() || '/api/auth/callback';
  const callbackUrl = new URL(callbackPath, destination.origin);
  callbackUrl.searchParams.set('code', code);
  callbackUrl.searchParams.set('next', `${destination.pathname}${destination.search}`);

  return NextResponse.redirect(callbackUrl);
}
