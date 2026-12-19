import { createHash, randomBytes, randomUUID } from 'crypto';
import { createPool, Pool, RowDataPacket } from 'mysql2/promise';
import { User, AuthMethod, StudentProfile, StudentProfileInput } from './types';
import { generateSalt, hashOtp, verifyOtpHash } from './crypto';
import { validateUsername } from './profile';

interface UserRow extends RowDataPacket {
  id: string;
  name: string | null;
  username?: string | null;
  email: string | null;
  phone: string | null;
  avatar: string | null;
  bio?: string | null;
  course?: string | null;
  exam_target?: string | null;
  profile_completed?: number | boolean | null;
  auth_method: AuthMethod;
  is_email_verified: number | boolean;
  is_phone_verified: number | boolean;
  created_at: Date | string;
  last_login_at: Date | string;
}

interface StudentProfileRow extends RowDataPacket {
  user_id: string;
  display_name: string;
  target_exam: string;
  school: string;
  target_score: string;
  daily_goal: number;
  focus_subjects: string;
  updated_at: Date | string;
}

interface SchemaColumnRow extends RowDataPacket {
  COLUMN_NAME: string;
}

interface SchemaIndexRow extends RowDataPacket {
  INDEX_NAME: string;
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
  var authProfileSchemaReady: Promise<void> | undefined;
  var authStudentProfileSchemaReady: Promise<void> | undefined;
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
  const username = row.username?.trim() || undefined;
  return {
    id: row.id,
    name: row.name || undefined,
    username,
    email: row.email || undefined,
    phone: row.phone || undefined,
    avatar: row.avatar || undefined,
    bio: row.bio || undefined,
    course: row.course || undefined,
    examTarget: row.exam_target || undefined,
    profileCompleted: Boolean(row.profile_completed) || Boolean(username),
    authMethod: row.auth_method,
    isEmailVerified: Boolean(row.is_email_verified),
    isPhoneVerified: Boolean(row.is_phone_verified),
    createdAt: toIsoString(row.created_at),
    lastLoginAt: toIsoString(row.last_login_at),
  };
}

async function ensureUserProfileColumns(): Promise<void> {
  if (!globalThis.authProfileSchemaReady) {
    globalThis.authProfileSchemaReady = (async () => {
      const pool = getPool();
      const [colRows] = await pool.execute<SchemaColumnRow[]>(
        `SELECT COLUMN_NAME
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'auth_users'`
      );
      const existingCols = new Set(colRows.map((row) => row.COLUMN_NAME.toLowerCase()));

      const alterParts: string[] = [];
      if (!existingCols.has('username')) {
        alterParts.push('ADD COLUMN username VARCHAR(32) NULL');
      }
      if (!existingCols.has('bio')) {
        alterParts.push('ADD COLUMN bio VARCHAR(280) NULL');
      }
      if (!existingCols.has('course')) {
        alterParts.push('ADD COLUMN course VARCHAR(120) NULL');
      }
      if (!existingCols.has('exam_target')) {
        alterParts.push('ADD COLUMN exam_target VARCHAR(120) NULL');
      }
      if (!existingCols.has('profile_completed')) {
        alterParts.push('ADD COLUMN profile_completed TINYINT(1) NOT NULL DEFAULT 0');
      }

      if (alterParts.length > 0) {
        await pool.execute(`ALTER TABLE auth_users ${alterParts.join(', ')}`);
      }

      const [indexRows] = await pool.execute<SchemaIndexRow[]>(
        `SELECT INDEX_NAME
         FROM INFORMATION_SCHEMA.STATISTICS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = 'auth_users'
           AND COLUMN_NAME = 'username'
           AND NON_UNIQUE = 0`
      );

      if (indexRows.length === 0) {
        await pool.execute(
          'ALTER TABLE auth_users ADD UNIQUE INDEX uniq_auth_users_username (username)'
        );
      }
    })().catch((err) => {
      globalThis.authProfileSchemaReady = undefined;
      throw err;
    });
  }

  await globalThis.authProfileSchemaReady;
}

async function ensureStudentProfileSchema(): Promise<void> {
  if (!globalThis.authStudentProfileSchemaReady) {
    globalThis.authStudentProfileSchemaReady = getPool()
      .execute(
        `CREATE TABLE IF NOT EXISTS auth_student_profiles (
          user_id VARCHAR(36) NOT NULL PRIMARY KEY,
          display_name VARCHAR(80) NOT NULL,
          target_exam VARCHAR(120) NOT NULL,
          school VARCHAR(100) NOT NULL,
          target_score VARCHAR(30) NOT NULL,
          daily_goal SMALLINT UNSIGNED NOT NULL,
          focus_subjects VARCHAR(120) NOT NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
      )
      .then(() => undefined)
      .catch((error: unknown) => {
        globalThis.authStudentProfileSchemaReady = undefined;
        throw error;
      });
  }

  await globalThis.authStudentProfileSchemaReady;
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

export class AuthModeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthModeError';
  }
}

export async function verifyOtp(
  identifier: string,
  inputOtp: string,
  type: 'phone' | 'email',
  mode: 'login' | 'signup' = 'signup'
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

    const accountColumn = type === 'email' ? 'email' : 'phone';
    const [userRows] = await connection.execute<UserRow[]>(
      `SELECT id FROM auth_users WHERE ${accountColumn} = ? LIMIT 1 FOR UPDATE`,
      [cleanId]
    );
    if (mode === 'login' && !userRows[0]) {
      throw new AuthModeError('No account was found. Choose Sign up to create one.');
    }
    if (mode === 'signup' && userRows[0]) {
      throw new AuthModeError('This account already exists. Choose Log in to continue.');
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
  mode = 'signup',
}: {
  email?: string;
  phone?: string;
  name?: string;
  avatar?: string;
  authMethod: AuthMethod;
  mode?: 'login' | 'signup';
}): Promise<User> {
  const cleanEmail = email ? email.trim().toLowerCase() : undefined;
  const cleanPhone = phone ? phone.trim() : undefined;
  if (!cleanEmail && !cleanPhone) {
    throw new Error('A verified email address or phone number is required to create a user.');
  }

  await ensureUserProfileColumns();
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

    if (mode === 'login' && !existingUser) {
      throw new AuthModeError('No account was found. Choose Sign up to create one.');
    }
    if (mode === 'signup' && existingUser) {
      throw new AuthModeError('This account already exists. Choose Log in to continue.');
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

      const isProfileDone = Boolean(existingUser.profile_completed) || Boolean(existingUser.username);
      const updatedName =
        name && (!existingUser.name || existingUser.name.startsWith('User ') || !isProfileDone)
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
      `https://api.dicebear.com/7.x/avataaars/svg?seed=${cleanEmail || cleanPhone || 'PYQPoint'}`;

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
      username: undefined,
      email: cleanEmail,
      phone: cleanPhone,
      avatar: userAvatar,
      bio: undefined,
      course: undefined,
      examTarget: undefined,
      profileCompleted: false,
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
  await ensureUserProfileColumns();
  const [rows] = await getPool().execute<UserRow[]>(
    'SELECT * FROM auth_users WHERE id = ? LIMIT 1',
    [id]
  );
  return rows[0] ? mapUser(rows[0]) : undefined;
}

function mapStudentProfile(row: StudentProfileRow): StudentProfile {
  return {
    displayName: row.display_name,
    targetExam: row.target_exam,
    school: row.school,
    targetScore: row.target_score,
    dailyGoal: Number(row.daily_goal),
    focusSubjects: row.focus_subjects,
    updatedAt: toIsoString(row.updated_at),
  };
}

export async function getStudentProfile(userId: string): Promise<StudentProfile | null> {
  await ensureStudentProfileSchema();
  const [rows] = await getPool().execute<StudentProfileRow[]>(
    'SELECT * FROM auth_student_profiles WHERE user_id = ? LIMIT 1',
    [userId]
  );
  return rows[0] ? mapStudentProfile(rows[0]) : null;
}

export async function saveStudentProfile(
  userId: string,
  profile: StudentProfileInput
): Promise<StudentProfile> {
  await ensureStudentProfileSchema();
  const pool = getPool();
  await pool.execute(
    `INSERT INTO auth_student_profiles
      (user_id, display_name, target_exam, school, target_score, daily_goal, focus_subjects)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
      display_name = VALUES(display_name),
      target_exam = VALUES(target_exam),
      school = VALUES(school),
      target_score = VALUES(target_score),
      daily_goal = VALUES(daily_goal),
      focus_subjects = VALUES(focus_subjects)`,
    [
      userId,
      profile.displayName,
      profile.targetExam,
      profile.school,
      profile.targetScore,
      profile.dailyGoal,
      profile.focusSubjects,
    ]
  );

  const [rows] = await pool.execute<StudentProfileRow[]>(
    'SELECT * FROM auth_student_profiles WHERE user_id = ? LIMIT 1',
    [userId]
  );
  if (!rows[0]) {
    throw new Error('Student profile was not saved.');
  }

  return mapStudentProfile(rows[0]);
}

export async function isUsernameAvailable(
  rawUsername: string,
  excludeUserId?: string
): Promise<{ available: boolean; normalized: string; error?: string }> {
  const validation = validateUsername(rawUsername);
  if (!validation.valid) {
    return {
      available: false,
      normalized: validation.normalized,
      error: validation.error,
    };
  }

  await ensureUserProfileColumns();
  const [rows] = await getPool().execute<UserRow[]>(
    'SELECT id FROM auth_users WHERE username = ? LIMIT 1',
    [validation.normalized]
  );

  const existing = rows[0];
  if (existing && existing.id !== excludeUserId) {
    return {
      available: false,
      normalized: validation.normalized,
      error: 'This username is already taken.',
    };
  }

  return {
    available: true,
    normalized: validation.normalized,
  };
}

export type CompleteProfileResult =
  | { success: true; user: User }
  | { success: false; code: 'INVALID_INPUT' | 'USERNAME_TAKEN' | 'NOT_FOUND'; message: string };

export async function completeUserProfile({
  userId,
  name,
  username,
  bio,
  course,
  examTarget,
}: {
  userId: string;
  name: string;
  username: string;
  bio?: string;
  course?: string;
  examTarget?: string;
}): Promise<CompleteProfileResult> {
  const cleanName = name.trim();
  if (cleanName.length < 2 || cleanName.length > 80) {
    return {
      success: false,
      code: 'INVALID_INPUT',
      message: 'Full name must be between 2 and 80 characters.',
    };
  }

  const usernameCheck = validateUsername(username);
  if (!usernameCheck.valid) {
    return {
      success: false,
      code: 'INVALID_INPUT',
      message: usernameCheck.error || 'Invalid username.',
    };
  }

  const cleanBio = bio?.trim().slice(0, 280) || null;
  const cleanCourse = course?.trim().slice(0, 120) || null;
  const cleanExamTarget = examTarget?.trim().slice(0, 120) || null;

  await ensureUserProfileColumns();
  const connection = await getPool().getConnection();

  try {
    await connection.beginTransaction();

    const [userRows] = await connection.execute<UserRow[]>(
      'SELECT * FROM auth_users WHERE id = ? LIMIT 1 FOR UPDATE',
      [userId]
    );
    const existingUser = userRows[0];
    if (!existingUser) {
      await connection.rollback();
      return {
        success: false,
        code: 'NOT_FOUND',
        message: 'User account not found.',
      };
    }

    const [dupRows] = await connection.execute<UserRow[]>(
      'SELECT id FROM auth_users WHERE username = ? AND id <> ? LIMIT 1 FOR UPDATE',
      [usernameCheck.normalized, userId]
    );
    if (dupRows[0]) {
      await connection.rollback();
      return {
        success: false,
        code: 'USERNAME_TAKEN',
        message: 'This username is already taken. Please choose another.',
      };
    }

    await connection.execute(
      `UPDATE auth_users
       SET name = ?, username = ?, bio = ?, course = ?, exam_target = ?, profile_completed = 1
       WHERE id = ?`,
      [cleanName, usernameCheck.normalized, cleanBio, cleanCourse, cleanExamTarget, userId]
    );

    await connection.commit();

    return {
      success: true,
      user: mapUser({
        ...existingUser,
        name: cleanName,
        username: usernameCheck.normalized,
        bio: cleanBio,
        course: cleanCourse,
        exam_target: cleanExamTarget,
        profile_completed: 1,
      }),
    };
  } catch (error: unknown) {
    await connection.rollback();
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: string }).code === 'ER_DUP_ENTRY'
    ) {
      return {
        success: false,
        code: 'USERNAME_TAKEN',
        message: 'This username is already taken. Please choose another.',
      };
    }
    throw error;
  } finally {
    connection.release();
  }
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
