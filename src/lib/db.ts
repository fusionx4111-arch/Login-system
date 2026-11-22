import fs from 'fs';
import path from 'path';
import { User, StoredOtp, RateLimitEntry, AuthMethod } from './types';
import { generateSalt, hashOtp, verifyOtpHash } from './crypto';

interface DatabaseSchema {
  users: User[];
  otps: StoredOtp[];
  rateLimits: RateLimitEntry[];
}

const DB_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'db.json');

// Memory cache with atomic disk persistence
let dbCache: DatabaseSchema | null = null;

function ensureDbFile(): DatabaseSchema {
  if (dbCache) return dbCache;

  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }

  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      dbCache = JSON.parse(raw);
      return dbCache!;
    } catch {
      // If corrupted, initialize fresh
    }
  }

  dbCache = {
    users: [],
    otps: [],
    rateLimits: [],
  };
  saveDb(dbCache);
  return dbCache;
}

function saveDb(data: DatabaseSchema) {
  dbCache = data;
  try {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
    const tempFile = `${DB_FILE}.tmp.${Date.now()}`;
    fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempFile, DB_FILE);
  } catch (err) {
    console.error('Error saving database:', err);
  }
}

/**
 * Clean up expired OTPs and expired rate limits periodically
 */
export function purgeExpiredRecords() {
  const db = ensureDbFile();
  const now = Date.now();
  const validOtps = db.otps.filter((o) => o.expiresAt > now);
  const validRateLimits = db.rateLimits.filter((r) => r.resetAt > now);

  if (validOtps.length !== db.otps.length || validRateLimits.length !== db.rateLimits.length) {
    db.otps = validOtps;
    db.rateLimits = validRateLimits;
    saveDb(db);
  }
}

/**
 * Check rate limit for sending OTPs:
 * - 30 seconds cooldown between successive OTP requests
 * - Max 5 OTP requests per 10 minutes per identifier
 */
export function checkSendRateLimit(identifier: string): { allowed: boolean; retryAfter?: number; error?: string } {
  const db = ensureDbFile();
  const now = Date.now();
  const cleanId = identifier.trim().toLowerCase();

  // 1. Check existing OTP cooldown (30s)
  const existingOtp = db.otps.find((o) => o.identifier === cleanId && o.expiresAt > now);
  if (existingOtp && now - existingOtp.lastSentAt < 30 * 1000) {
    const secondsRemaining = Math.ceil((30 * 1000 - (now - existingOtp.lastSentAt)) / 1000);
    return {
      allowed: false,
      retryAfter: secondsRemaining,
      error: `Please wait ${secondsRemaining}s before requesting a new OTP.`,
    };
  }

  // 2. Check 10-minute frequency window
  const windowMs = 10 * 60 * 1000;
  let entry = db.rateLimits.find((r) => r.identifier === cleanId);
  if (!entry || entry.resetAt <= now) {
    entry = { identifier: cleanId, count: 1, resetAt: now + windowMs };
    db.rateLimits = db.rateLimits.filter((r) => r.identifier !== cleanId);
    db.rateLimits.push(entry);
    saveDb(db);
    return { allowed: true };
  }

  if (entry.count >= 5) {
    const secondsRemaining = Math.ceil((entry.resetAt - now) / 1000);
    return {
      allowed: false,
      retryAfter: secondsRemaining,
      error: `Too many OTP requests. Please wait ${Math.ceil(secondsRemaining / 60)} minutes.`,
    };
  }

  entry.count += 1;
  saveDb(db);
  return { allowed: true };
}

/**
 * Store a new hashed OTP.
 * OTP expiration: 5 minutes.
 * Attempt limit: 5 attempts.
 * NEVER stores plain OTP!
 */
export function storeHashedOtp(
  identifier: string,
  plainOtp: string,
  type: 'phone' | 'email'
): { id: string; expiresAt: number } {
  const db = ensureDbFile();
  const now = Date.now();
  const cleanId = identifier.trim().toLowerCase();
  const salt = generateSalt();
  const hashedOtp = hashOtp(cleanId, plainOtp, salt);
  const expiresAt = now + 5 * 60 * 1000; // 5 minutes

  // Invalidate any existing OTP for this identifier
  db.otps = db.otps.filter((o) => o.identifier !== cleanId);

  const otpRecord: StoredOtp = {
    id: `otp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    identifier: cleanId,
    type,
    hashedOtp,
    salt,
    attempts: 0,
    maxAttempts: 5,
    expiresAt,
    createdAt: now,
    lastSentAt: now,
  };

  db.otps.push(otpRecord);
  saveDb(db);
  return { id: otpRecord.id, expiresAt };
}

/**
 * Verify OTP against stored hash with attempt limits and expiration
 */
export function verifyOtp(
  identifier: string,
  inputOtp: string,
  type: 'phone' | 'email'
): { success: boolean; error?: string; remainingAttempts?: number } {
  const db = ensureDbFile();
  const now = Date.now();
  const cleanId = identifier.trim().toLowerCase();

  const record = db.otps.find((o) => o.identifier === cleanId && o.type === type);

  if (!record) {
    return { success: false, error: 'No active OTP found. Please request a new code.' };
  }

  if (record.expiresAt <= now) {
    db.otps = db.otps.filter((o) => o.id !== record.id);
    saveDb(db);
    return { success: false, error: 'OTP has expired. Please request a new code.' };
  }

  if (record.attempts >= record.maxAttempts) {
    db.otps = db.otps.filter((o) => o.id !== record.id);
    saveDb(db);
    return {
      success: false,
      error: 'Maximum verification attempts exceeded. For your security, this OTP has been invalidated.',
    };
  }

  // Increment attempt counter before checking
  record.attempts += 1;

  const isValid = verifyOtpHash(cleanId, inputOtp, record.salt, record.hashedOtp);

  if (!isValid) {
    const remaining = record.maxAttempts - record.attempts;
    if (remaining <= 0) {
      db.otps = db.otps.filter((o) => o.id !== record.id);
      saveDb(db);
      return {
        success: false,
        error: 'Too many incorrect attempts. This OTP has been invalidated. Please request a new one.',
        remainingAttempts: 0,
      };
    }
    saveDb(db);
    return {
      success: false,
      error: `Incorrect OTP. You have ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      remainingAttempts: remaining,
    };
  }

  // OTP verified successfully! Delete it so it cannot be reused (one-time use)
  db.otps = db.otps.filter((o) => o.id !== record.id);
  saveDb(db);

  return { success: true };
}

/**
 * Find or create user account.
 * Handles account linking across Google OAuth and Email OTP so no duplicate accounts exist.
 */
export function findOrCreateUser({
  email,
  phone,
  name,
  avatar,
  authMethod,
}: {
  email?: string;
  phone?: string;
  name?: string;
  avatar?: string;
  authMethod: AuthMethod;
}): User {
  const db = ensureDbFile();
  const now = new Date().toISOString();
  const cleanEmail = email ? email.trim().toLowerCase() : undefined;
  const cleanPhone = phone ? phone.trim() : undefined;

  let existingUser: User | undefined;

  if (cleanEmail) {
    existingUser = db.users.find((u) => u.email?.toLowerCase() === cleanEmail);
  }
  if (!existingUser && cleanPhone) {
    existingUser = db.users.find((u) => u.phone === cleanPhone);
  }

  if (existingUser) {
    // Update existing user profile & last login
    if (name && (!existingUser.name || existingUser.name.startsWith('User '))) {
      existingUser.name = name;
    }
    if (avatar && !existingUser.avatar) {
      existingUser.avatar = avatar;
    }
    if (cleanPhone && !existingUser.phone) {
      existingUser.phone = cleanPhone;
      existingUser.isPhoneVerified = true;
    }
    if (cleanEmail && !existingUser.email) {
      existingUser.email = cleanEmail;
      existingUser.isEmailVerified = true;
    }
    existingUser.lastLoginAt = now;
    existingUser.authMethod = authMethod; // Most recent sign in method
    saveDb(db);
    return existingUser;
  }

  // Create new user
  const newUser: User = {
    id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
    name: name || (cleanEmail ? cleanEmail.split('@')[0] : `User ${cleanPhone?.slice(-4) || 'New'}`),
    email: cleanEmail,
    phone: cleanPhone,
    avatar: avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${cleanEmail || cleanPhone || 'AuthPulse'}`,
    authMethod,
    isEmailVerified: Boolean(cleanEmail),
    isPhoneVerified: Boolean(cleanPhone),
    createdAt: now,
    lastLoginAt: now,
  };

  db.users.push(newUser);
  saveDb(db);
  return newUser;
}

export function getUserById(id: string): User | undefined {
  const db = ensureDbFile();
  return db.users.find((u) => u.id === id);
}
