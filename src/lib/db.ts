import { createHash, randomBytes, randomUUID } from 'crypto';
import { createPool, Pool, RowDataPacket } from 'mysql2/promise';
import { User, AuthMethod } from './types';
import { generateSalt, hashOtp, verifyOtpHash } from './crypto';

interface UserRow extends RowDataPacket {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  avatar: string | null;
  auth_method: AuthMethod;
  is_email_verified: number | boolean;
  is_phone_verified: number | boolean;
  created_at: Date | string;
  last_login_at: Date | string;
}

interface OtpRow extends RowDataPacket {
  id: string;
  identifier: string;
  otp_type: 'phone' | 'email';
  hashed_otp: string;
  salt: string;
  attempts: number;
  max_attempts: number;
  expires_at: number | string;
  created_at: number | string;
  last_sent_at: number | string;
}

interface RateLimitRow extends RowDataPacket {
  request_count: number;
  reset_at: number | string;
}

interface LastSentOtpRow extends RowDataPacket {
  last_sent_at: number | string;
}

declare global {
  var authMysqlPool: Pool | undefined;
}

function getPool(): Pool {
  if (globalThis.authMysqlPool) return globalThis.authMysqlPool;

  const connectionUrl = process.env.DATABASE_URL || process.env.MYSQL_URL;
  let options;

  if (connectionUrl) {
    const url = new URL(connectionUrl);
    if (url.protocol !== 'mysql:') {
      throw new Error('DATABASE_URL must use the mysql:// protocol.');
    }

    options = {
      host: url.hostname,
      port: url.port ? Number(url.port) : 3306,
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.slice(1)),
    };
  } else {
    const host = process.env.MYSQLHOST || process.env.DB_HOST;
    const user = process.env.MYSQLUSER || process.env.DB_USER;
    const password = process.env.MYSQLPASSWORD || process.env.DB_PASSWORD;
    const database = process.env.MYSQLDATABASE || process.env.DB_NAME;

    if (!host || !user || !password || !database) {
      throw new Error(
        'MySQL is not configured. Set DATABASE_URL (or MYSQL_URL) in the server environment.'
      );
    }

    options = {
      host,
      port: Number(process.env.MYSQLPORT || process.env.DB_PORT || 3306),
      user,
      password,
      database,
    };
  }

  globalThis.authMysqlPool = createPool({
    ...options,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: 'utf8mb4',
    timezone: 'Z',
    dateStrings: true,
  });

  return globalThis.authMysqlPool;
}

function normalizeIdentifier(identifier: string): string {
  return identifier.trim().toLowerCase();
}

function toIsoString(value: Date | string): string {
  if (value instanceof Date) return value.toISOString();
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) {
    throw new Error('MySQL returned an invalid user timestamp.');
  }
  return date.toISOString();
}

function mapUser(row: UserRow): User {
  return {
    id: row.id,
    name: row.name || undefined,
    email: row.email || undefined,
    phone: row.phone || undefined,
    avatar: row.avatar || undefined,
    authMethod: row.auth_method,
    isEmailVerified: Boolean(row.is_email_verified),
    isPhoneVerified: Boolean(row.is_phone_verified),
    createdAt: toIsoString(row.created_at),
    lastLoginAt: toIsoString(row.last_login_at),
  };
}

export async function purgeExpiredRecords(): Promise<void> {
  const now = Date.now();
  const pool = getPool();
  await pool.execute('DELETE FROM auth_otps WHERE expires_at <= ?', [now]);
  await pool.execute('DELETE FROM auth_rate_limits WHERE reset_at <= ?', [now]);
}

export async function checkIpRateLimit(
  ipAddress: string,
  maxRequests = 15,
  windowMs = 10 * 60 * 1000
): Promise<{ allowed: true } | { allowed: false; retryAfter: number; error: string }> {
  const cleanIp = ipAddress.trim().slice(0, 100);
  if (!cleanIp || cleanIp === 'unknown') {
    return { allowed: true };
  }

  const key = `ip:${cleanIp}`;
  const now = Date.now();
  const connection = await getPool().getConnection();

  try {
    await connection.beginTransaction();
    await connection.execute(
      'INSERT IGNORE INTO auth_rate_limits (identifier, request_count, reset_at) VALUES (?, 0, ?)',
      [key, now + windowMs]
    );

    const [rows] = await connection.execute<RateLimitRow[]>(
      'SELECT request_count, reset_at FROM auth_rate_limits WHERE identifier = ? FOR UPDATE',
      [key]
    );
    const rateLimit = rows[0];
    if (!rateLimit) {
      await connection.commit();
      return { allowed: true };
    }

    const resetAt = Number(rateLimit.reset_at);
    const requestCount = Number(rateLimit.request_count);

    if (resetAt <= now) {
      await connection.execute(
        'UPDATE auth_rate_limits SET request_count = 1, reset_at = ? WHERE identifier = ?',
        [now + windowMs, key]
      );
      await connection.commit();
      return { allowed: true };
    }

    if (requestCount >= maxRequests) {
      const retryAfter = Math.ceil((resetAt - now) / 1000);
      await connection.rollback();
      return {
        allowed: false,
        retryAfter,
        error: `Too many requests from your network. Please wait ${Math.ceil(retryAfter / 60)} minutes.`,
      };
    }

    await connection.execute(
      'UPDATE auth_rate_limits SET request_count = request_count + 1 WHERE identifier = ?',
      [key]
    );
    await connection.commit();
    return { allowed: true };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export type StoreOtpResult =
  | { allowed: true; expiresAt: number }
  | { allowed: false; retryAfter: number; error: string };

/**
 * Apply the send limits and persist the hashed OTP in one transaction.
 */
export async function storeHashedOtp(
  identifier: string,
  plainOtp: string,
  type: 'phone' | 'email'
): Promise<StoreOtpResult> {
  const cleanId = normalizeIdentifier(identifier);
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const connection = await getPool().getConnection();

  try {
    await connection.beginTransaction();

    await connection.execute(
      'INSERT IGNORE INTO auth_rate_limits (identifier, request_count, reset_at) VALUES (?, 0, ?)',
      [cleanId, now + windowMs]
    );

    const [rateRows] = await connection.execute<RateLimitRow[]>(
      'SELECT request_count, reset_at FROM auth_rate_limits WHERE identifier = ? FOR UPDATE',
      [cleanId]
    );
    const rateLimit = rateRows[0];
    if (!rateLimit) throw new Error('Failed to initialize the OTP rate limit record.');

    const [otpRows] = await connection.execute<LastSentOtpRow[]>(
      'SELECT last_sent_at FROM auth_otps WHERE identifier = ? AND expires_at > ? FOR UPDATE',
      [cleanId, now]
    );
    const lastSentAt = otpRows[0] ? Number(otpRows[0].last_sent_at) : undefined;

    if (lastSentAt !== undefined && now - lastSentAt < 30_000) {
      const retryAfter = Math.ceil((30_000 - (now - lastSentAt)) / 1000);
      await connection.rollback();
      return {
        allowed: false,
        retryAfter,
        error: `Please wait ${retryAfter}s before requesting a new OTP.`,
      };
    }

    const resetAt = Number(rateLimit.reset_at);
    const requestCount = Number(rateLimit.request_count);

    if (resetAt <= now) {
      await connection.execute(
        'UPDATE auth_rate_limits SET request_count = 1, reset_at = ? WHERE identifier = ?',
        [now + windowMs, cleanId]
      );
    } else if (requestCount >= 5) {
      const retryAfter = Math.ceil((resetAt - now) / 1000);
      await connection.rollback();
      return {
        allowed: false,
        retryAfter,
        error: `Too many OTP requests. Please wait ${Math.ceil(retryAfter / 60)} minutes.`,
      };
    } else {
      await connection.execute(
        'UPDATE auth_rate_limits SET request_count = request_count + 1 WHERE identifier = ?',
        [cleanId]
      );
    }

    const salt = generateSalt();
    const hashedOtp = hashOtp(cleanId, plainOtp, salt);
    const expiresAt = now + 5 * 60 * 1000;

    await connection.execute('DELETE FROM auth_otps WHERE identifier = ?', [cleanId]);
    await connection.execute(
      `INSERT INTO auth_otps
        (id, identifier, otp_type, hashed_otp, salt, attempts, max_attempts, expires_at, created_at, last_sent_at)
       VALUES (?, ?, ?, ?, ?, 0, 5, ?, ?, ?)`,
      [randomUUID(), cleanId, type, hashedOtp, salt, expiresAt, now, now]
    );

    await connection.commit();
    return { allowed: true, expiresAt };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function verifyOtp(
  identifier: string,
  inputOtp: string,
  type: 'phone' | 'email'
): Promise<{ success: boolean; error?: string; remainingAttempts?: number }> {
  const cleanId = normalizeIdentifier(identifier);
  const now = Date.now();
  const connection = await getPool().getConnection();

  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<OtpRow[]>(
      'SELECT * FROM auth_otps WHERE identifier = ? AND otp_type = ? FOR UPDATE',
      [cleanId, type]
    );
    const record = rows[0];

    if (!record) {
      await connection.commit();
      return { success: false, error: 'No active OTP found. Please request a new code.' };
    }

    if (Number(record.expires_at) <= now) {
      await connection.execute('DELETE FROM auth_otps WHERE id = ?', [record.id]);
      await connection.commit();
      return { success: false, error: 'OTP has expired. Please request a new code.' };
    }

    const attempts = Number(record.attempts);
    const maxAttempts = Number(record.max_attempts);
    if (attempts >= maxAttempts) {
      await connection.execute('DELETE FROM auth_otps WHERE id = ?', [record.id]);
      await connection.commit();
      return {
        success: false,
        error: 'Maximum verification attempts exceeded. For your security, this OTP has been invalidated.',
      };
    }

    const updatedAttempts = attempts + 1;
    const isValid = verifyOtpHash(cleanId, inputOtp, record.salt, record.hashed_otp);

    if (!isValid) {
      const remainingAttempts = maxAttempts - updatedAttempts;
      if (remainingAttempts <= 0) {
        await connection.execute('DELETE FROM auth_otps WHERE id = ?', [record.id]);
        await connection.commit();
        return {
          success: false,
          error: 'Too many incorrect attempts. This OTP has been invalidated. Please request a new one.',
          remainingAttempts: 0,
        };
      }

      await connection.execute('UPDATE auth_otps SET attempts = ? WHERE id = ?', [
        updatedAttempts,
        record.id,
      ]);
      await connection.commit();
      return {
        success: false,
        error: `Incorrect OTP. You have ${remainingAttempts} attempt${remainingAttempts === 1 ? '' : 's'} remaining.`,
        remainingAttempts,
      };
    }

    await connection.execute('DELETE FROM auth_otps WHERE id = ?', [record.id]);
    await connection.commit();
    return { success: true };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function findOrCreateUser({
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
}): Promise<User> {
  const cleanEmail = email ? email.trim().toLowerCase() : undefined;
  const cleanPhone = phone ? phone.trim() : undefined;
  if (!cleanEmail && !cleanPhone) {
    throw new Error('A verified email address or phone number is required to create a user.');
  }

  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();

    let existingUser: UserRow | undefined;
    if (cleanEmail) {
      const [rows] = await connection.execute<UserRow[]>(
        'SELECT * FROM auth_users WHERE email = ? LIMIT 1 FOR UPDATE',
        [cleanEmail]
      );
      existingUser = rows[0];
    }
    if (!existingUser && cleanPhone) {
      const [rows] = await connection.execute<UserRow[]>(
        'SELECT * FROM auth_users WHERE phone = ? LIMIT 1 FOR UPDATE',
        [cleanPhone]
      );
      existingUser = rows[0];
    }

    if (existingUser) {
      if (cleanEmail && existingUser.email !== cleanEmail) {
        const [rows] = await connection.execute<UserRow[]>(
          'SELECT id FROM auth_users WHERE email = ? LIMIT 1 FOR UPDATE',
          [cleanEmail]
        );
        if (rows[0] && rows[0].id !== existingUser.id) {
          throw new Error('That email address is already linked to another account.');
        }
      }
      if (cleanPhone && existingUser.phone !== cleanPhone) {
        const [rows] = await connection.execute<UserRow[]>(
          'SELECT id FROM auth_users WHERE phone = ? LIMIT 1 FOR UPDATE',
          [cleanPhone]
        );
        if (rows[0] && rows[0].id !== existingUser.id) {
          throw new Error('That phone number is already linked to another account.');
        }
      }

      const updatedName =
        name && (!existingUser.name || existingUser.name.startsWith('User '))
          ? name
          : existingUser.name;
      const updatedAvatar = existingUser.avatar || avatar || null;
      const updatedEmail = existingUser.email || cleanEmail || null;
      const updatedPhone = existingUser.phone || cleanPhone || null;
      const emailVerified =
        Boolean(existingUser.is_email_verified) || Boolean(cleanEmail && !existingUser.email);
      const phoneVerified =
        Boolean(existingUser.is_phone_verified) || Boolean(cleanPhone && !existingUser.phone);

      await connection.execute(
        `UPDATE auth_users
         SET name = ?, email = ?, phone = ?, avatar = ?, auth_method = ?,
             is_email_verified = ?, is_phone_verified = ?, last_login_at = ?
         WHERE id = ?`,
        [
          updatedName,
          updatedEmail,
          updatedPhone,
          updatedAvatar,
          authMethod,
          emailVerified,
          phoneVerified,
          new Date(),
          existingUser.id,
        ]
      );
      await connection.commit();

      return mapUser({
        ...existingUser,
        name: updatedName,
        email: updatedEmail,
        phone: updatedPhone,
        avatar: updatedAvatar,
        auth_method: authMethod,
        is_email_verified: emailVerified,
        is_phone_verified: phoneVerified,
        last_login_at: new Date(),
      });
    }

    const now = new Date();
    const userId = randomUUID();
    const userName =
      name || (cleanEmail ? cleanEmail.split('@')[0] : `User ${cleanPhone?.slice(-4) || 'New'}`);
    const userAvatar =
      avatar ||
      `https://api.dicebear.com/7.x/avataaars/svg?seed=${cleanEmail || cleanPhone || 'AuthPulse'}`;

    await connection.execute(
      `INSERT INTO auth_users
        (id, name, email, phone, avatar, auth_method, is_email_verified, is_phone_verified, created_at, last_login_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        userName,
        cleanEmail || null,
        cleanPhone || null,
        userAvatar,
        authMethod,
        Boolean(cleanEmail),
        Boolean(cleanPhone),
        now,
        now,
      ]
    );
    await connection.commit();

    return {
      id: userId,
      name: userName,
      email: cleanEmail,
      phone: cleanPhone,
      avatar: userAvatar,
      authMethod,
      isEmailVerified: Boolean(cleanEmail),
      isPhoneVerified: Boolean(cleanPhone),
      createdAt: now.toISOString(),
      lastLoginAt: now.toISOString(),
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function getUserById(id: string): Promise<User | undefined> {
  const [rows] = await getPool().execute<UserRow[]>(
    'SELECT * FROM auth_users WHERE id = ? LIMIT 1',
    [id]
  );
  return rows[0] ? mapUser(rows[0]) : undefined;
}

interface SsoCodeRow extends RowDataPacket {
  code_hash: string;
  user_id: string;
  redirect_origin: string;
  expires_at: number | string;
}

declare global {
  var authSsoTableReady: Promise<void> | undefined;
}

function hashSsoCode(code: string): string {
  return createHash('sha256').update(code.trim()).digest('hex');
}

async function ensureSsoTable(): Promise<void> {
  if (!globalThis.authSsoTableReady) {
    globalThis.authSsoTableReady = getPool()
      .execute(
        `CREATE TABLE IF NOT EXISTS auth_sso_codes (
          code_hash VARCHAR(64) PRIMARY KEY,
          user_id VARCHAR(64) NOT NULL,
          redirect_origin VARCHAR(255) NOT NULL,
          expires_at BIGINT NOT NULL,
          created_at BIGINT NOT NULL,
          INDEX idx_sso_expires (expires_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
      )
      .then(() => undefined)
      .catch((err) => {
        globalThis.authSsoTableReady = undefined;
        throw err;
      });
  }
  await globalThis.authSsoTableReady;
}

/**
 * Create a single-use, origin-bound 60-second SSO authorization code
 * for cross-domain handoff (e.g. *.vercel.app sites without shared cookies).
 */
export async function createSsoCode(userId: string, redirectOrigin: string): Promise<string> {
  await ensureSsoTable();
  const pool = getPool();
  const now = Date.now();
  const expiresAt = now + 60_000;
  const rawCode = randomBytes(32).toString('hex');
  const codeHash = hashSsoCode(rawCode);

  await pool.execute('DELETE FROM auth_sso_codes WHERE expires_at <= ?', [now]);
  await pool.execute(
    `INSERT INTO auth_sso_codes (code_hash, user_id, redirect_origin, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [codeHash, userId, redirectOrigin, expiresAt, now]
  );

  return rawCode;
}

/**
 * Consume a single-use SSO code atomically inside a transaction.
 */
export async function consumeSsoCode(
  rawCode: string,
  expectedOrigin: string
): Promise<string | null> {
  await ensureSsoTable();
  const codeHash = hashSsoCode(rawCode);
  const now = Date.now();
  const connection = await getPool().getConnection();

  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<SsoCodeRow[]>(
      'SELECT code_hash, user_id, redirect_origin, expires_at FROM auth_sso_codes WHERE code_hash = ? FOR UPDATE',
      [codeHash]
    );
    const record = rows[0];
    if (!record) {
      await connection.commit();
      return null;
    }

    // Single-use: always delete immediately once looked up
    await connection.execute('DELETE FROM auth_sso_codes WHERE code_hash = ?', [codeHash]);

    if (Number(record.expires_at) <= now || record.redirect_origin !== expectedOrigin) {
      await connection.commit();
      return null;
    }

    await connection.commit();
    return record.user_id;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
