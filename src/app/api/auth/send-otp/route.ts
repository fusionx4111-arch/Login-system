import { NextRequest, NextResponse } from 'next/server';
import { storeHashedOtp, purgeExpiredRecords, checkIpRateLimit } from '@/lib/db';
import { generateOtp } from '@/lib/crypto';
import { sendOtpSms } from '@/lib/sms';
import { sendOtpEmail } from '@/lib/email';
import { SendOtpRequest } from '@/lib/types';

// Simple email regex validation
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
// E.164 phone regex (e.g., +919876543210 or +15551234567)
const PHONE_REGEX = /^\+[1-9]\d{6,14}$/;

export async function POST(req: NextRequest) {
  try {
    await purgeExpiredRecords();

    const forwardedFor = req.headers.get('x-forwarded-for');
    const clientIp =
      forwardedFor?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip')?.trim() ||
      'unknown';
    const ipLimit = await checkIpRateLimit(clientIp);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: ipLimit.error,
          retryAfter: ipLimit.retryAfter,
        },
        { status: 429 }
      );
    }

    const body: SendOtpRequest = await req.json();
    const { type, identifier } = body;

    if (!type || !identifier) {
      return NextResponse.json(
        { success: false, message: 'Missing type or identifier' },
        { status: 400 }
      );
    }

    const cleanIdentifier = identifier.trim();

    // 1. Validation
    if (type === 'email') {
      if (!EMAIL_REGEX.test(cleanIdentifier)) {
        return NextResponse.json(
          { success: false, message: 'Please enter a valid email address (e.g. name@example.com)' },
          { status: 400 }
        );
      }
    } else if (type === 'phone') {
      // Clean spaces and dashes
      const sanitizedPhone = cleanIdentifier.replace(/[\s()-]/g, '');
      if (!PHONE_REGEX.test(sanitizedPhone)) {
        return NextResponse.json(
          {
            success: false,
            message: 'Please enter a valid international phone number with country code (e.g. +91 98765 43210)',
          },
          { status: 400 }
        );
      }
    } else {
      return NextResponse.json(
        { success: false, message: 'Invalid authentication type' },
        { status: 400 }
      );
    }

    // 2. Generate 6-digit OTP
    const plainOtp = generateOtp();

    // 3. Atomically enforce rate limits and store the hashed OTP.
    const storedOtp = await storeHashedOtp(cleanIdentifier, plainOtp, type);
    if (!storedOtp.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: storedOtp.error,
          retryAfter: storedOtp.retryAfter,
        },
        { status: 429 }
      );
    }

    // 5. Dispatch via corresponding provider
    let sendResult;
    if (type === 'phone') {
      sendResult = await sendOtpSms(cleanIdentifier, plainOtp);
    } else {
      sendResult = await sendOtpEmail(cleanIdentifier, plainOtp);
    }

    if (!sendResult.success) {
      return NextResponse.json(
        {
          success: false,
          message: sendResult.error || 'Failed to deliver OTP. Please check your credentials.',
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `A 6-digit verification code has been sent to ${cleanIdentifier}`,
      expiresIn: Math.floor((storedOtp.expiresAt - Date.now()) / 1000),
      retryAfter: 30, // 30 seconds countdown for resend
    });
  } catch (err: unknown) {
    console.error('Error in send-otp:', err);
    return NextResponse.json(
      { success: false, message: 'Internal server error while processing OTP' },
      { status: 500 }
    );
  }
}
