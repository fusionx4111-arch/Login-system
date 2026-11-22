import { NextRequest, NextResponse } from 'next/server';
import { checkSendRateLimit, storeHashedOtp, purgeExpiredRecords } from '@/lib/db';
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
    purgeExpiredRecords();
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

    // 2. Check rate limit
    const rateLimitCheck = checkSendRateLimit(cleanIdentifier);
    if (!rateLimitCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: rateLimitCheck.error || 'Rate limit exceeded',
          retryAfter: rateLimitCheck.retryAfter,
        },
        { status: 429 }
      );
    }

    // 3. Generate 6-digit OTP
    const plainOtp = generateOtp();

    // 4. Store hashed OTP (Never plain text!)
    const { expiresAt } = storeHashedOtp(cleanIdentifier, plainOtp, type);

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
      expiresIn: Math.floor((expiresAt - Date.now()) / 1000),
      retryAfter: 30, // 30 seconds countdown for resend
      devOtp: sendResult.devOtp, // Available in dev environment
    });
  } catch (err: unknown) {
    console.error('Error in send-otp:', err);
    return NextResponse.json(
      { success: false, message: 'Internal server error while processing OTP' },
      { status: 500 }
    );
  }
}
