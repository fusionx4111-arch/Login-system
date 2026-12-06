import { NextRequest, NextResponse } from 'next/server';
import { verifyOtp, findOrCreateUser, purgeExpiredRecords } from '@/lib/db';
import { signSessionToken } from '@/lib/crypto';
import { VerifyOtpRequest } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    await purgeExpiredRecords();
    const body: VerifyOtpRequest = await req.json();
    const { type, identifier, otp } = body;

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
    const verification = await verifyOtp(cleanIdentifier, cleanOtp, type);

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
    });

    // 3. Create secure signed JWT
    const token = await signSessionToken(user);

    // 4. Set secure HTTP-only cookie
    const response = NextResponse.json({
      success: true,
      message: 'Authentication successful! Redirecting...',
      user,
      token,
    });

    response.cookies.set('auth_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60, // 7 days
    });

    return response;
  } catch (err: unknown) {
    console.error('Error in verify-otp:', err);
    return NextResponse.json(
      { success: false, message: 'Internal server error during verification' },
      { status: 500 }
    );
  }
}
