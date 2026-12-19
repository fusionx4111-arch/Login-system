import { NextRequest, NextResponse } from 'next/server';
import { OAuth2Client } from 'google-auth-library';
import { AuthModeError, findOrCreateUser } from '@/lib/db';
import { signSessionToken } from '@/lib/crypto';
import { getDefaultRedirectUrl, setSessionCookie } from '@/lib/session';
import { GoogleAuthRequest } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    const googleClientId = (
      process.env.GOOGLE_CLIENT_ID ||
      process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
      ''
    ).trim();

    if (!googleClientId) {
      return NextResponse.json(
        {
          success: false,
          message: 'Google Client ID is not configured on the server. Please check your environment variables.',
        },
        { status: 500 }
      );
    }

    const client = new OAuth2Client(googleClientId);
    const body: GoogleAuthRequest = await req.json();
    const { credential } = body;
    const mode = body.mode ?? 'signup';

    if (mode !== 'login' && mode !== 'signup') {
      return NextResponse.json(
        { success: false, message: 'Choose Log in or Sign up to continue.' },
        { status: 400 }
      );
    }

    if (!credential || typeof credential !== 'string') {
      return NextResponse.json(
        { success: false, message: 'Missing Google authentication credential' },
        { status: 400 }
      );
    }

    // Verify Google ID Token securely on server
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: googleClientId,
    });

    const payload = ticket.getPayload();
    if (!payload || !payload.email || payload.email_verified !== true) {
      return NextResponse.json(
        { success: false, message: 'Google account email is missing or not verified' },
        { status: 400 }
      );
    }

    const email = payload.email;
    const name = payload.name || payload.email.split('@')[0];
    const picture = payload.picture || '';

    // Link or create user with verified email
    const user = await findOrCreateUser({
      email,
      name,
      avatar: picture,
      authMethod: 'google',
      mode,
    });

    const token = await signSessionToken(user);

    const response = NextResponse.json({
      success: true,
      message: `Signed in as ${user.name}`,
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
    console.error('Error verifying Google Auth:', err);
    return NextResponse.json(
      {
        success: false,
        message: 'Google authentication verification failed',
      },
      { status: 401 }
    );
  }
}
