import { NextRequest, NextResponse } from 'next/server';
import { AuthModeError, verifyOtp, findOrCreateUser, purgeExpiredRecords } from '@/lib/db';
import { signSessionToken } from '@/lib/crypto';
import { getDefaultRedirectUrl, setSessionCookie } from '@/lib/session';
import { VerifyOtpRequest } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    await purgeExpiredRecords();
    const body: VerifyOtpRequest = await req.json();
    const { type, identifier, otp } = body;
    const mode = body.mode ?? 'signup';

    if (mode !== 'login' && mode !== 'signup') {
      return NextResponse.json(
        { success: false, message: 'Choose Log in or Sign up to continue.' },
        { status: 400 }
      );
    }

    if (!type || !identifier || !otp) {
      return NextResponse.json(
        { success: false, message: 'Missing type, identifier, or OTP code' },
        { status: 400 }
      );
    }

    const cleanOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      return NextResponse.json(
        { success: false, message: 'Verification code must be exactly 6 numeric digits' },
        { status: 400 }
      );
    }

    const cleanIdentifier = identifier.trim();

    // 1. Verify OTP with attempt limits and expiry check
    const verification = await verifyOtp(cleanIdentifier, cleanOtp, type, mode);

    if (!verification.success) {
      return NextResponse.json(
        {
          success: false,
          message: verification.error || 'Invalid OTP code',
          remainingAttempts: verification.remainingAttempts,
        },
        { status: 400 }
      );
    }

    // 2. Find or create user account (Account linking prevented duplicates)
    const user = await findOrCreateUser({
      email: type === 'email' ? cleanIdentifier : undefined,
      phone: type === 'phone' ? cleanIdentifier : undefined,
      authMethod: type,
      mode,
    });

    // 3. Create secure signed JWT
    const token = await signSessionToken(user);

    // 4. Set secure HTTP-only cookie
    const response = NextResponse.json({
      success: true,
      message: 'Authentication successful! Redirecting...',
      user,
      hasDefaultRedirect: Boolean(getDefaultRedirectUrl()),
    });

    setSessionCookie(response, token);

    return response;
  } catch (err: unknown) {
    if (err instanceof AuthModeError) {
      return NextResponse.json(
        { success: false, message: err.message },
        { status: 409 }
      );
    }
    console.error('Error in verify-otp:', err);
    return NextResponse.json(
      { success: false, message: 'Internal server error during verification' },
      { status: 500 }
    );
  }
}
