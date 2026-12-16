import { NextRequest, NextResponse } from 'next/server';
import { signSessionToken, verifySessionToken } from '@/lib/crypto';
import { completeUserProfile } from '@/lib/db';
import { getDefaultRedirectUrl, getSessionTokenFromRequest, setSessionCookie } from '@/lib/session';
import { CompleteProfileRequest } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    const token = getSessionTokenFromRequest(req);
    if (!token) {
      return NextResponse.json(
        { success: false, message: 'Authentication required. Please sign in again.' },
        { status: 401 }
      );
    }

    const payload = await verifySessionToken(token);
    if (!payload || typeof payload.sub !== 'string') {
      return NextResponse.json(
        { success: false, message: 'Your session has expired. Please sign in again.' },
        { status: 401 }
      );
    }

    const body = (await req.json()) as Partial<CompleteProfileRequest>;
    const name = typeof body.name === 'string' ? body.name : '';
    const username = typeof body.username === 'string' ? body.username : '';
    const bio = typeof body.bio === 'string' ? body.bio : undefined;
    const course = typeof body.course === 'string' ? body.course : undefined;
    const examTarget = typeof body.examTarget === 'string' ? body.examTarget : undefined;

    const result = await completeUserProfile({
      userId: payload.sub,
      name,
      username,
      bio,
      course,
      examTarget,
    });

    if (!result.success) {
      const status =
        result.code === 'USERNAME_TAKEN' ? 409 : result.code === 'NOT_FOUND' ? 404 : 400;
      return NextResponse.json(
        { success: false, code: result.code, message: result.message },
        { status }
      );
    }

    const updatedToken = await signSessionToken(result.user);
    const response = NextResponse.json({
      success: true,
      message: 'Profile created successfully!',
      user: result.user,
      hasDefaultRedirect: Boolean(getDefaultRedirectUrl()),
    });
    setSessionCookie(response, updatedToken);

    return response;
  } catch (err) {
    console.error('Error in /api/auth/profile:', err);
    return NextResponse.json(
      { success: false, message: 'Internal server error while saving profile.' },
      { status: 500 }
    );
  }
}
