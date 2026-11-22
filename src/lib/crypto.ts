import crypto from 'crypto';
import { SignJWT, jwtVerify } from 'jose';
import { User } from './types';

const JWT_SECRET_STRING = process.env.JWT_SECRET || 'authpulse-super-secret-key-change-in-production-2026';
const JWT_SECRET = new TextEncoder().encode(JWT_SECRET_STRING);

// OTP Pepper for HMAC hashing
const OTP_PEPPER = process.env.OTP_PEPPER || 'authpulse-otp-salt-pepper-2026';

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
    .createHmac('sha256', OTP_PEPPER)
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
    avatar: user.avatar,
    authMethod: user.authMethod,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(JWT_SECRET);

  return jwt;
}

/**
 * Verify a JWT session token
 */
export async function verifySessionToken(token: string): Promise<Record<string, unknown> | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload as Record<string, unknown>;
  } catch {
    return null;
  }
}
