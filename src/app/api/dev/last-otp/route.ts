import { NextResponse } from 'next/server';
import { getRecentDevMessages } from '@/lib/email';

export async function GET() {
  if (
    process.env.NODE_ENV !== 'development' ||
    process.env.ENABLE_DEV_OTP_INSPECTOR !== 'true'
  ) {
    return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 });
  }

  const messages = getRecentDevMessages();
  return NextResponse.json({
    success: true,
    messages,
  });
}
