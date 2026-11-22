import { NextResponse } from 'next/server';
import { getRecentDevMessages } from '@/lib/email';

export async function GET() {
  const messages = getRecentDevMessages();
  return NextResponse.json({
    success: true,
    messages,
  });
}
