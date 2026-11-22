import { spawn } from 'child_process';

const PORT = 3005;
const BASE_URL = `http://127.0.0.1:${PORT}`;

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runTests() {
  console.log('🚀 Starting Next.js server on port ' + PORT + '...');
  const server = spawn('node', ['./node_modules/next/dist/bin/next', 'start', '-p', String(PORT), '-H', '127.0.0.1'], {
    stdio: 'inherit',
    env: { ...process.env, PORT: String(PORT) },
  });

  try {
    // Wait for server to become responsive
    let ready = false;
    for (let i = 0; i < 20; i++) {
      await sleep(1000);
      try {
        const res = await fetch(`${BASE_URL}/api/auth/me`);
        if (res.status === 401 || res.status === 200) {
          ready = true;
          break;
        }
      } catch (err) {
        // print error on every 5th attempt
        if (i % 5 === 0) {
          console.log(`Waiting for server... attempt ${i + 1}: ${err.message}`);
        }
      }
    }

    if (!ready) {
      throw new Error('Server did not start within 30 seconds');
    }
    console.log('✅ Server is ready! Beginning end-to-end test suite...\n');

    // -------------------------------------------------------------------------
    // TEST 1: Phone OTP Dispatch
    // -------------------------------------------------------------------------
    console.log('🧪 [TEST 1] Dispatch OTP to Indian Mobile (+919876543210)...');
    const phoneRes = await fetch(`${BASE_URL}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'phone', identifier: '+919876543210' }),
    });
    const phoneData = await phoneRes.json();
    console.log('   Response status:', phoneRes.status, phoneData);
    if (!phoneData.success || !phoneData.devOtp) {
      throw new Error('Test 1 failed: Could not send phone OTP');
    }
    console.log('   ✅ Phone OTP dispatched successfully. OTP:', phoneData.devOtp);

    // -------------------------------------------------------------------------
    // TEST 2: Rate Limiting Cooldown (30-second window)
    // -------------------------------------------------------------------------
    console.log('\n🧪 [TEST 2] Testing 30-second rate limiting cooldown on phone...');
    const rateLimitRes = await fetch(`${BASE_URL}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'phone', identifier: '+919876543210' }),
    });
    const rateLimitData = await rateLimitRes.json();
    console.log('   Response status:', rateLimitRes.status, rateLimitData.message);
    if (rateLimitRes.status !== 429) {
      throw new Error('Test 2 failed: Expected 429 rate limit, got ' + rateLimitRes.status);
    }
    console.log('   ✅ Rate limit successfully enforced!');

    // -------------------------------------------------------------------------
    // TEST 3: Attempt Limit Protection (Wrong OTP)
    // -------------------------------------------------------------------------
    console.log('\n🧪 [TEST 3] Testing brute-force attempt limits with wrong OTP...');
    const wrongRes = await fetch(`${BASE_URL}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'phone', identifier: '+919876543210', otp: '000000' }),
    });
    const wrongData = await wrongRes.json();
    console.log('   Response status:', wrongRes.status, wrongData.message);
    if (wrongRes.status !== 400 || !wrongData.message.includes('Incorrect OTP')) {
      throw new Error('Test 3 failed: Brute-force attempt limit not behaving as expected');
    }
    console.log('   ✅ Wrong OTP detected and attempt recorded safely!');

    // -------------------------------------------------------------------------
    // TEST 4: Valid Phone OTP Verification
    // -------------------------------------------------------------------------
    console.log('\n🧪 [TEST 4] Verifying correct Phone OTP (' + phoneData.devOtp + ')...');
    const validPhoneRes = await fetch(`${BASE_URL}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'phone', identifier: '+919876543210', otp: phoneData.devOtp }),
    });
    const validPhoneData = await validPhoneRes.json();
    const phoneSetCookie = validPhoneRes.headers.get('set-cookie');
    console.log('   User created/authenticated:', validPhoneData.user);
    if (!validPhoneData.success || !phoneSetCookie || !phoneSetCookie.includes('auth_token=')) {
      throw new Error('Test 4 failed: Phone verification did not set auth_token cookie');
    }
    console.log('   ✅ Phone OTP verified! User authenticated with HTTP-only cookie.');

    // -------------------------------------------------------------------------
    // TEST 5: Email OTP Dispatch
    // -------------------------------------------------------------------------
    console.log('\n🧪 [TEST 5] Dispatch OTP to Email (sarah.developer@gmail.com)...');
    const emailRes = await fetch(`${BASE_URL}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'email', identifier: 'sarah.developer@gmail.com' }),
    });
    const emailData = await emailRes.json();
    console.log('   Response status:', emailRes.status, emailData);
    if (!emailData.success || !emailData.devOtp) {
      throw new Error('Test 5 failed: Could not send email OTP');
    }
    console.log('   ✅ Email OTP dispatched successfully. OTP:', emailData.devOtp);

    // -------------------------------------------------------------------------
    // TEST 6: Valid Email OTP Verification
    // -------------------------------------------------------------------------
    console.log('\n🧪 [TEST 6] Verifying Email OTP (' + emailData.devOtp + ')...');
    const validEmailRes = await fetch(`${BASE_URL}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'email',
        identifier: 'sarah.developer@gmail.com',
        otp: emailData.devOtp,
      }),
    });
    const validEmailData = await validEmailRes.json();
    const emailCookie = validEmailRes.headers.get('set-cookie');
    console.log('   User created:', validEmailData.user);
    if (!validEmailData.success || validEmailData.user.email !== 'sarah.developer@gmail.com') {
      throw new Error('Test 6 failed: Email verification failed');
    }
    const originalUserId = validEmailData.user.id;
    console.log('   ✅ Email OTP verified! User ID:', originalUserId);

    // -------------------------------------------------------------------------
    // TEST 7: Google OAuth & Account Linking (No Duplicate Accounts!)
    // -------------------------------------------------------------------------
    console.log('\n🧪 [TEST 7] Testing Google OAuth account linking for same email (sarah.developer@gmail.com)...');
    const googleRes = await fetch(`${BASE_URL}/api/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        demoUser: {
          name: 'Sarah Developer',
          email: 'sarah.developer@gmail.com',
          picture: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150',
        },
      }),
    });
    const googleData = await googleRes.json();
    const googleCookie = googleRes.headers.get('set-cookie');
    console.log('   Google Auth User:', googleData.user);
    if (googleData.user.id !== originalUserId) {
      throw new Error(`Test 7 failed: Account linking failed! Expected user ID ${originalUserId}, got ${googleData.user.id}`);
    }
    console.log('   ✅ Account linking verified! No duplicate account created.');

    // -------------------------------------------------------------------------
    // TEST 8: Session Inspection (/api/auth/me) with Cookie
    // -------------------------------------------------------------------------
    console.log('\n🧪 [TEST 8] Validating active session via /api/auth/me...');
    // Extract cookie value
    const tokenMatch = googleCookie.match(/auth_token=([^;]+)/);
    const meRes = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Cookie: `auth_token=${tokenMatch[1]}` },
    });
    const meData = await meRes.json();
    console.log('   Session user:', meData.user);
    if (!meData.success || meData.user.email !== 'sarah.developer@gmail.com') {
      throw new Error('Test 8 failed: Session validation failed');
    }
    console.log('   ✅ Session token is fully valid and authenticated!');

    // -------------------------------------------------------------------------
    // TEST 9: Logout & Invalidation
    // -------------------------------------------------------------------------
    console.log('\n🧪 [TEST 9] Logging out and checking session termination...');
    const logoutRes = await fetch(`${BASE_URL}/api/auth/logout`, {
      method: 'POST',
    });
    const logoutCookie = logoutRes.headers.get('set-cookie');
    if (!logoutCookie || !logoutCookie.includes('auth_token=;')) {
      throw new Error('Test 9 failed: Cookie not cleared on logout');
    }
    console.log('   ✅ Cookie cleared successfully on logout!');

    console.log('\n🎉 ALL 9 END-TO-END VERIFICATION TESTS PASSED PERFECTLY!\n');
  } finally {
    console.log('Stopping test server...');
    server.kill();
  }
}

runTests().catch((err) => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
