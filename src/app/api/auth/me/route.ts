import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken } from '@/lib/crypto';
import { getUserById } from '@/lib/db';
import { getDefaultRedirectUrl, getSessionTokenFromRequest } from '@/lib/session';

export async function GET(req: NextRequest) {
  const hasDefaultRedirect = Boolean(getDefaultRedirectUrl());
  try {
    const token = getSessionTokenFromRequest(req);
    if (!token) {
      return NextResponse.json({ success: false, user: null, hasDefaultRedirect }, { status: 401 });
    }

    const payload = await verifySessionToken(token);
    if (!payload || typeof payload.sub !== 'string') {
      return NextResponse.json({ success: false, user: null, hasDefaultRedirect }, { status: 401 });
    }

    const user = await getUserById(payload.sub);
    if (!user) {
      return NextResponse.json({ success: false, user: null, hasDefaultRedirect }, { status: 401 });
    }

    return NextResponse.json({
      success: true,
      user,
      hasDefaultRedirect,
    });
  } catch (err) {
    console.error('Error in /api/auth/me:', err);
    return NextResponse.json({ success: false, user: null, hasDefaultRedirect }, { status: 500 });
  }
}
