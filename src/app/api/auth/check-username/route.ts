import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken } from '@/lib/crypto';
import { isUsernameAvailable } from '@/lib/db';
import { getSessionTokenFromRequest } from '@/lib/session';

export async function GET(req: NextRequest) {
  try {
    const rawUsername = req.nextUrl.searchParams.get('username') || '';

    let excludeUserId: string | undefined;
    const token = getSessionTokenFromRequest(req);
    if (token) {
      const payload = await verifySessionToken(token);
      if (payload && typeof payload.sub === 'string') {
        excludeUserId = payload.sub;
      }
    }

    const result = await isUsernameAvailable(rawUsername, excludeUserId);

    return NextResponse.json({
      success: true,
      available: result.available,
      normalized: result.normalized,
      message: result.error || (result.available ? 'Username is available.' : 'Username is unavailable.'),
    });
  } catch (err) {
    console.error('Error in /api/auth/check-username:', err);
    return NextResponse.json(
      { success: false, available: false, message: 'Could not verify username availability.' },
      { status: 500 }
    );
  }
}
