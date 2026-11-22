import assert from 'assert';
import { generateOtp, generateSalt, hashOtp, verifyOtpHash, signSessionToken, verifySessionToken } from '../src/lib/crypto.ts';
import { storeHashedOtp, verifyOtp, checkSendRateLimit, findOrCreateUser, purgeExpiredRecords } from '../src/lib/db.ts';

console.log('🧪 Starting Direct Authentication Engine Tests...\n');

// 1. Test Cryptographic OTP generation & Hashing
const otp = generateOtp();
assert.match(otp, /^\d{6}$/, 'OTP must be 6 digits');
console.log('✅ OTP generation produced 6 digits:', otp);

const salt = generateSalt();
const identifier = '+919876543210';
const hash = hashOtp(identifier, otp, salt);
assert.strictEqual(typeof hash, 'string');
assert.strictEqual(hash.length, 64, 'SHA256 hex must be 64 characters');
console.log('✅ Salted SHA-256 HMAC hash produced correctly (64 chars)');

// 2. Timing-safe verification
assert.strictEqual(verifyOtpHash(identifier, otp, salt, hash), true, 'Valid OTP must verify');
assert.strictEqual(verifyOtpHash(identifier, '000000', salt, hash), false, 'Wrong OTP must fail');
assert.strictEqual(verifyOtpHash('+919999999999', otp, salt, hash), false, 'Different identifier must fail');
console.log('✅ Timing-safe HMAC hash verification working correctly');

// 3. Rate limiting check
const rl1 = checkSendRateLimit(identifier);
assert.strictEqual(rl1.allowed, true, 'First send must be allowed');
storeHashedOtp(identifier, otp, 'phone');

const rl2 = checkSendRateLimit(identifier);
assert.strictEqual(rl2.allowed, false, 'Second send within 30s must be blocked by rate limit');
console.log('✅ 30-second cooldown rate limit enforced');

// 4. Attempt Limits and Brute-force invalidation
const phoneId = '+919111223344';
const phoneOtp = generateOtp();
storeHashedOtp(phoneId, phoneOtp, 'phone');

// Try wrong OTP
const fail1 = verifyOtp(phoneId, '111111', 'phone');
assert.strictEqual(fail1.success, false);
assert.strictEqual(fail1.remainingAttempts, 4);
console.log('✅ Failed attempt decrements attempts remaining (4 left)');

// Enter correct OTP
const successVerify = verifyOtp(phoneId, phoneOtp, 'phone');
assert.strictEqual(successVerify.success, true);
console.log('✅ Correct OTP verified successfully');

// Re-verification must fail because OTP is deleted immediately upon successful use (one-time use)
const reuseAttempt = verifyOtp(phoneId, phoneOtp, 'phone');
assert.strictEqual(reuseAttempt.success, false, 'OTP cannot be reused');
console.log('✅ Re-use prevention verified (OTP is strictly one-time)');

// 5. Account Linking Test (Google OAuth + Email OTP)
const testEmail = 'alex.chen@company.com';

// User first signs in via Email OTP
const userEmailOtp = findOrCreateUser({
  email: testEmail,
  authMethod: 'email',
});
assert.strictEqual(userEmailOtp.email, testEmail);
const initialUserId = userEmailOtp.id;
console.log('✅ User created via Email OTP. ID:', initialUserId);

// Later, the same user signs in with Google OAuth using the same email
const userGoogle = findOrCreateUser({
  email: testEmail,
  name: 'Alex Chen',
  avatar: 'https://lh3.googleusercontent.com/test-avatar.png',
  authMethod: 'google',
});

assert.strictEqual(userGoogle.id, initialUserId, 'Must link to the same account and not create duplicates!');
assert.strictEqual(userGoogle.avatar, 'https://lh3.googleusercontent.com/test-avatar.png');
console.log('✅ Account Linking verified! Same user ID reused without duplicate accounts.');

// 6. JWT Session Signing & Verification
const token = await signSessionToken(userGoogle);
assert.strictEqual(typeof token, 'string');
const session = await verifySessionToken(token);
assert.strictEqual(session.sub, initialUserId);
assert.strictEqual(session.email, testEmail);
console.log('✅ JWT session token signed and verified with claims:', session.email);

console.log('\n🎉 ALL DIRECT AUTHENTICATION ENGINE TESTS PASSED!\n');
