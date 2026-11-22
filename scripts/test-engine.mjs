import assert from 'assert';
import crypto from 'crypto';
import { SignJWT, jwtVerify } from 'jose';

console.log('🧪 Running Core Authentication Algorithm & Security Tests...\n');

// 1. 6-Digit OTP Generation
function generateOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}

const otp = generateOtp();
assert.match(otp, /^\d{6}$/);
console.log('✅ Generated 6-digit cryptographic OTP:', otp);

// 2. Salted HMAC-SHA256 Hashing & Timing-Safe Verification
const PEPPER = 'authpulse-test-pepper';
function hashOtp(identifier, otp, salt) {
  return crypto
    .createHmac('sha256', PEPPER)
    .update(`${identifier.trim().toLowerCase()}:${salt}:${otp.trim()}`)
    .digest('hex');
}

function verifyOtpHash(identifier, inputOtp, salt, storedHash) {
  const computedHash = hashOtp(identifier, inputOtp, salt);
  const storedBuf = Buffer.from(storedHash, 'hex');
  const compBuf = Buffer.from(computedHash, 'hex');
  if (storedBuf.length !== compBuf.length) return false;
  return crypto.timingSafeEqual(storedBuf, compBuf);
}

const salt = crypto.randomBytes(16).toString('hex');
const phone = '+919876543210';
const hashed = hashOtp(phone, otp, salt);

assert.strictEqual(verifyOtpHash(phone, otp, salt, hashed), true);
assert.strictEqual(verifyOtpHash(phone, '999999', salt, hashed), false);
assert.strictEqual(verifyOtpHash('+919999999999', otp, salt, hashed), false);
console.log('✅ Timing-safe HMAC-SHA256 verification passed!');

// 3. JWT Signing & Verification
const JWT_SECRET = new TextEncoder().encode('authpulse-jwt-secret-key-2026');
const mockUser = {
  id: 'usr_123456',
  name: 'Ananya Sharma',
  phone: '+919876543210',
  authMethod: 'phone',
  isPhoneVerified: true,
};

const token = await new SignJWT({
  sub: mockUser.id,
  name: mockUser.name,
  phone: mockUser.phone,
  authMethod: mockUser.authMethod,
})
  .setProtectedHeader({ alg: 'HS256' })
  .setIssuedAt()
  .setExpirationTime('7d')
  .sign(JWT_SECRET);

assert.strictEqual(typeof token, 'string');
const { payload } = await jwtVerify(token, JWT_SECRET);
assert.strictEqual(payload.sub, 'usr_123456');
assert.strictEqual(payload.phone, '+919876543210');
console.log('✅ JWT session token generated and claims verified:', payload.sub, payload.phone);

console.log('\n🎉 ALL CRYPTO & SECURITY ALGORITHMS VALIDATED SUCCESSFULLY!\n');
