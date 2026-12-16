import crypto from 'crypto';
import { SignJWT, jwtVerify } from 'jose';
import { User } from './types';

const DEV_FALLBACK_JWT_SECRET = 'dev-only-insecure-jwt-secret-do-not-use-in-prod';
const DEV_FALLBACK_OTP_PEPPER = 'dev-only-insecure-otp-pepper-do-not-use-in-prod';
const KNOWN_INSECURE_DEFAULTS = new Set([
  'authpulse-super-secret-jwt-key-change-in-production-2026',
  'authpulse-super-secret-key-change-in-production-2026',
  'authpulse-otp-salt-pepper-2026',
]);

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET?.trim();
  if (process.env.NODE_ENV === 'production') {
    if (!secret || secret.length < 32 || KNOWN_INSECURE_DEFAULTS.has(secret)) {
      throw new Error(
        'JWT_SECRET must be set to a unique random string of at least 32 characters in production.'
      );
    }
    return new TextEncoder().encode(secret);
  }
  return new TextEncoder().encode(secret || DEV_FALLBACK_JWT_SECRET);
}

function getOtpPepper(): string {
  const pepper = process.env.OTP_PEPPER?.trim();
  if (process.env.NODE_ENV === 'production') {
    if (!pepper || pepper.length < 16 || KNOWN_INSECURE_DEFAULTS.has(pepper)) {
      throw new Error(
        'OTP_PEPPER must be set to a unique random string of at least 16 characters in production.'
      );
    }
    return pepper;
  }
  return pepper || DEV_FALLBACK_OTP_PEPPER;
}

/**
 * Generate a cryptographically secure 6-digit OTP
 */
export function generateOtp(): string {
  // Generates 100000 to 999999
  const num = crypto.randomInt(100000, 1000000);
  return num.toString();
}

/**
 * Generate a random salt for hashing
 */
export function generateSalt(): string {
  return crypto.randomBytes(16).toString('hex');
}

/**
 * Hash an OTP using SHA-256 with identifier, salt, and pepper.
 * NEVER store OTPs in plaintext.
 */
export function hashOtp(identifier: string, otp: string, salt: string): string {
  return crypto
    .createHmac('sha256', getOtpPepper())
    .update(`${identifier.trim().toLowerCase()}:${salt}:${otp.trim()}`)
    .digest('hex');
}

/**
 * Verify an input OTP against stored hash using timing-safe equal comparison.
 */
export function verifyOtpHash(
  identifier: string,
  inputOtp: string,
  salt: string,
  storedHash: string
): boolean {
  try {
    const computedHash = hashOtp(identifier, inputOtp, salt);
    const storedBuf = Buffer.from(storedHash, 'hex');
    const compBuf = Buffer.from(computedHash, 'hex');
    if (storedBuf.length !== compBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(storedBuf, compBuf);
  } catch {
    return false;
  }
}

/**
 * Sign a JWT for an authenticated user session
 */
export async function signSessionToken(user: User): Promise<string> {
  const jwt = await new SignJWT({
    sub: user.id,
    email: user.email,
    phone: user.phone,
    name: user.name,
    username: user.username,
    avatar: user.avatar,
    bio: user.bio,
    course: user.course,
    examTarget: user.examTarget,
    profileCompleted: user.profileCompleted,
    authMethod: user.authMethod,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getJwtSecret());

  return jwt;
}

/**
 * Verify a JWT session token
 */
export async function verifySessionToken(token: string): Promise<Record<string, unknown> | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    return payload as Record<string, unknown>;
  } catch {
    return null;
  }
}
