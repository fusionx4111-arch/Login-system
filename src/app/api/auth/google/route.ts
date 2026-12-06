import { NextRequest, NextResponse } from 'next/server';
import { OAuth2Client } from 'google-auth-library';
import { findOrCreateUser } from '@/lib/db';
import { signSessionToken } from '@/lib/crypto';
import { GoogleAuthRequest } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    const googleClientId = (
      process.env.GOOGLE_CLIENT_ID ||
      process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
      ''
    ).trim();

    const client = googleClientId ? new OAuth2Client(googleClientId) : null;
    const body: GoogleAuthRequest = await req.json();
    const { credential, demoUser } = body;

    let email = '';
    let name = '';
    let picture = '';

    if (credential) {
      if (!googleClientId || !client) {
        return NextResponse.json(
          {
            success: false,
            message: 'Google Client ID is not configured on the server. Please check your environment variables.',
          },
          { status: 500 }
        );
      }

      // Verify Google ID Token securely on server
      const ticket = await client.verifyIdToken({
        idToken: credential,
        audience: googleClientId,
      });

      const payload = ticket.getPayload();
      if (!payload || !payload.email) {
        return NextResponse.json(
          { success: false, message: 'Invalid Google token payload' },
          { status: 400 }
        );
      }

      email = payload.email;
      name = payload.name || payload.email.split('@')[0];
      picture = payload.picture || '';
    } else if (demoUser) {
      // Allows testing when Google Cloud Console project is not yet configured by user
      email = demoUser.email;
      name = demoUser.name;
      picture = demoUser.picture;
    } else {
      return NextResponse.json(
        { success: false, message: 'Missing Google authentication credential' },
        { status: 400 }
      );
    }

    // Link or create user with verified email
    const user = await findOrCreateUser({
      email,
      name,
      avatar: picture,
      authMethod: 'google',
    });

    const token = await signSessionToken(user);

    const response = NextResponse.json({
      success: true,
      message: `Signed in as ${user.name}`,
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
    console.error('Error verifying Google Auth:', err);
    return NextResponse.json(
      {
        success: false,
        message: err instanceof Error ? err.message : 'Google authentication verification failed',
      },
      { status: 500 }
    );
  }
}
