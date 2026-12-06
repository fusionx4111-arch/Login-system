import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken } from '@/lib/crypto';
import { getUserById } from '@/lib/db';

export async function GET(req: NextRequest) {
  try {
    let token = req.cookies.get('auth_token')?.value;

    if (!token) {
      const authHeader = req.headers.get('authorization');
      if (authHeader?.startsWith('Bearer ')) {
        token = authHeader.substring(7);
      }
    }

    if (!token) {
      return NextResponse.json({ success: false, user: null }, { status: 401 });
    }

    const payload = await verifySessionToken(token);
    if (!payload || !payload.sub) {
      return NextResponse.json({ success: false, user: null }, { status: 401 });
    }

    const user = await getUserById(payload.sub as string);
    if (!user) {
      return NextResponse.json({ success: false, user: null }, { status: 401 });
    }

    return NextResponse.json({
      success: true,
      user,
    });
  } catch (err) {
    console.error('Error in /api/auth/me:', err);
    return NextResponse.json({ success: false, user: null }, { status: 500 });
  }
}
