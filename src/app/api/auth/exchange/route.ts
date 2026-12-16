import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { signSessionToken } from '@/lib/crypto';
import { consumeSsoCode, getUserById } from '@/lib/db';

function verifyInternalSecret(provided: string | null): boolean {
  const expected = process.env.INTERNAL_API_SECRET?.trim();
  if (!expected || expected.length < 32 || !provided) {
    return false;
  }

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export async function POST(req: NextRequest) {
  try {
    if (!verifyInternalSecret(req.headers.get('x-internal-secret'))) {
      return NextResponse.json(
        { success: false, message: 'Unauthorized internal exchange request' },
        { status: 401 }
      );
    }

    const body = (await req.json()) as { code?: unknown; origin?: unknown };
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const origin = typeof body.origin === 'string' ? body.origin.trim() : '';

    if (!code || !origin) {
      return NextResponse.json(
        { success: false, message: 'Missing SSO code or origin' },
        { status: 400 }
      );
    }

    const userId = await consumeSsoCode(code, origin);
    if (!userId) {
      return NextResponse.json(
        { success: false, message: 'Invalid or expired SSO code' },
        { status: 401 }
      );
    }

    const user = await getUserById(userId);
    if (!user) {
      return NextResponse.json(
        { success: false, message: 'User account not found' },
        { status: 404 }
      );
    }

    const token = await signSessionToken(user);

    return NextResponse.json({
      success: true,
      user,
      token,
    });
  } catch (err) {
    console.error('Error in /api/auth/exchange:', err);
    return NextResponse.json(
      { success: false, message: 'Internal server error during SSO exchange' },
      { status: 500 }
    );
  }
}
