import { NextRequest, NextResponse } from 'next/server';
import { getStudentProfile, saveStudentProfile } from '@/lib/db';
import { getSessionTokenFromRequest } from '@/lib/session';
import { verifySessionToken } from '@/lib/crypto';
import type { StudentProfileInput } from '@/lib/types';

const TARGET_EXAMS = new Set([
  'CBSE Class 12 Boards',
  'CBSE Class 10 Boards',
  'JEE Main / Advanced',
  'NEET UG',
  'CUET UG',
]);

function response(
  body: Record<string, unknown>,
  status = 200
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

async function getAuthenticatedUserId(req: NextRequest): Promise<string | null> {
  const token = getSessionTokenFromRequest(req);
  if (!token) return null;

  const payload = await verifySessionToken(token);
  return payload && typeof payload.sub === 'string' ? payload.sub : null;
}

function parseStudentProfile(body: unknown): StudentProfileInput | string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return 'Enter your student profile details.';
  }

  const values = body as Record<string, unknown>;
  const displayName = typeof values.displayName === 'string' ? values.displayName.trim() : '';
  const targetExam = typeof values.targetExam === 'string' ? values.targetExam.trim() : '';
  const school = typeof values.school === 'string' ? values.school.trim() : '';
  const targetScore = typeof values.targetScore === 'string' ? values.targetScore.trim() : '';
  const focusSubjects =
    typeof values.focusSubjects === 'string' ? values.focusSubjects.trim() : '';
  const dailyGoal = values.dailyGoal;

  if (displayName.length < 2 || displayName.length > 80) {
    return 'Full name must be between 2 and 80 characters.';
  }
  if (!TARGET_EXAMS.has(targetExam)) {
    return 'Choose a valid target exam.';
  }
  if (!school || school.length > 100) {
    return 'Enter your school or institute (up to 100 characters).';
  }
  if (!targetScore || targetScore.length > 30) {
    return 'Enter a target score or percentage (up to 30 characters).';
  }
  if (
    typeof dailyGoal !== 'number' ||
    !Number.isInteger(dailyGoal) ||
    dailyGoal < 1 ||
    dailyGoal > 500
  ) {
    return 'Daily question goal must be between 1 and 500.';
  }
  if (!focusSubjects || focusSubjects.length > 120) {
    return 'Enter your focus subjects (up to 120 characters).';
  }

  return {
    displayName,
    targetExam,
    school,
    targetScore,
    dailyGoal,
    focusSubjects,
  };
}

export async function GET(req: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId(req);
    if (!userId) {
      return response({ success: false, message: 'Please sign in to access your student profile.' }, 401);
    }

    const profile = await getStudentProfile(userId);
    return response({ success: true, profile });
  } catch (error: unknown) {
    console.error('Error loading student profile:', error);
    return response({ success: false, message: 'Could not load your student profile.' }, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId(req);
    if (!userId) {
      return response({ success: false, message: 'Please sign in to save your student profile.' }, 401);
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return response({ success: false, message: 'Invalid profile data.' }, 400);
    }

    const parsed = parseStudentProfile(body);
    if (typeof parsed === 'string') {
      return response({ success: false, message: parsed }, 400);
    }

    const profile = await saveStudentProfile(userId, parsed);
    return response({ success: true, message: 'Student profile saved.', profile });
  } catch (error: unknown) {
    console.error('Error saving student profile:', error);
    return response({ success: false, message: 'Could not save your student profile.' }, 500);
  }
}
