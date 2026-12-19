# PYQPoint | Modern Passwordless Authentication System

A modern, production-ready, fully responsive **Login and Authentication Platform** built with **Next.js 15 (App Router)**, **TypeScript**, and **Tailwind CSS**.

Featuring three authentication methods:
1. **Phone Number Login** with SMS OTP Verification (Default: India `+91`)
2. **Gmail / Email Login** with 6-Digit Email OTP Verification
3. **Continue with Google** (Official Google OAuth 2.0 flow)

---

## 🌟 Key Features

### 1. 📱 Phone Number Login (OTP Verification)
- **International Country Code Selector**: Pre-configured with searchable countries; **India (`+91`) set as default**.
- **6-Digit OTP Verification Screen**: Dedicated 6-box input with:
  - Automatic focus advance to the next digit
  - Backspace navigation to previous box
  - Full paste support (e.g., pasting `123456` fills all 6 boxes automatically)
  - Arrow key navigation
  - Auto-submits on entering the 6th digit
- **30-Second Countdown Timer**: Animated cooldown timer for requesting new OTPs.
- **SMS Gateway Integration**: Pluggable support for **Twilio** and **Fast2SMS** (India), plus an in-app Dev Inspector.

### 2. ✉️ Gmail / Email Login (OTP Verification)
- Passwordless sign-in for any valid email address or Gmail.
- **Nodemailer SMTP integration**: Dispatches HTML emails with verification codes and security warnings.
- 5-minute expiration countdown and rate-limiting.

### 3. 🌐 Continue with Google (OAuth 2.0)
- Prominent Google button styled to official Google Brand guidelines with the official 4-color SVG logo.
- Server-side token verification using `google-auth-library`.
- Retrieves verified user name, email, and Google profile avatar.
- **Account Linking**: If a user signs in with Google using `user@domain.com` and previously signed in via Email OTP with the same email, both sessions link to the **exact same account** without creating duplicates.

### 4. 🛡️ Enterprise Security & Backend Protections
- **Zero Plaintext OTPs**: OTPs are salted and hashed using **HMAC-SHA256** with an isolated secret pepper before storage.
- **Brute-Force Immunity**: Maximum 5 attempts per OTP code before automatic invalidation.
- **Rate Limiting**: 30-second cooldown per identifier and a 10-minute frequency window.
- **Timing-Safe Equality**: Verification uses `crypto.timingSafeEqual` to eliminate timing attacks.
- **5-Minute Expiry**: OTP records expire strictly after 5 minutes and are automatically purged.
- **Session Security**: Signed JWT session tokens with HTTP-only, SameSite cookies.
- **Student Profile Storage**: PYQPoint academic profiles are saved per authenticated user in MySQL and returned only to the owner.

### 5. 🎨 Modern SaaS UI / UX
- Centered glassmorphic card with gradient background and ambient mesh glow.
- Welcome message: *"Welcome Back!"* & *"Sign in to continue to your account."*
- Smooth tab transitions and interactive states.
- Toast notification system (Success, Error, Info, Warning).
- Terms & Conditions and Privacy Policy modals.
- Post-login **User Dashboard** with celebration confetti, active session data, security audit cards, and sign-out.

---

## 🚀 Quick Start

### 1. Start Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 2. Build for Production
```bash
npm run build
npm start
```

---

## ⚙️ Environment Variables Configuration (`.env.local`)

Copy `.env.example` to `.env.local` and populate your credentials:

```bash
# MySQL (Railway or local MySQL)
DATABASE_URL=mysql://USER:PASSWORD@HOST:PORT/fusionx_auth

# Security Keys
JWT_SECRET=your-32-char-random-jwt-secret
OTP_PEPPER=your-salt-pepper-string

# Google OAuth 2.0 (Google Cloud Console)
NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret

# Email Delivery (one Gmail SMTP sender)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-16-char-gmail-app-password
# Optional; if omitted, PYQPoint uses SMTP_USER as the From address.
EMAIL_FROM="PYQPoint Security" <your-email@gmail.com>

# SMS Delivery (Twilio)
TWILIO_ACCOUNT_SID=your-twilio-sid
TWILIO_AUTH_TOKEN=your-twilio-auth-token
TWILIO_PHONE_NUMBER=+1234567890

# SMS Delivery for India (Fast2SMS)
FAST2SMS_API_KEY=your-fast2sms-api-key
```

Run the `fusionx_auth` table-creation SQL against your MySQL database before starting
the app. For local development, put the database connection URL in `.env.local`.
For deployment, set `DATABASE_URL` in the Railway app service using the MySQL
service's private connection URL. Keep the URL server-side; do not expose it through
a `NEXT_PUBLIC_` variable or commit it to source control.

The authenticated `/api/auth/student-profile` endpoint creates the
`auth_student_profiles` table on first use. The MySQL account must have
permission to create tables; profile records are keyed by the verified session
user ID.

> **Note for Local Testing**: When external SMTP or SMS credentials are left blank in `.env.local`, PYQPoint operates in **Dev Mode**: OTPs are logged directly in the terminal and displayed in the bottom-left **Dev OTP Inspector** drawer with a 1-click **Auto-Fill & Verify** button for rapid testing!

### Configure the OTP email sender

The app uses one active SMTP sender. To switch Gmail accounts, enable 2-Step
Verification on the account, create a Google App Password, and update
`SMTP_USER` and `SMTP_PASS` in `.env.local` (or the deployment's server-side
environment settings). Never use your regular Gmail password or commit these
credentials. Leave `EMAIL_FROM` blank to use the configured Gmail address with
the PYQPoint Security display name; if you set it, use that same Gmail address.

Changing the email wording cannot guarantee inbox placement. For production,
use a consistent sender and a transactional email provider on a domain you
control, with SPF, DKIM, and DMARC configured and aligned with the From address.
Avoid rotating Gmail accounts to try to bypass spam filtering; it can reduce
sender trust. Review the provider's delivery logs and the domain's authentication
records when messages land in Spam.

### Connect login to the PyqPoint website

For deployments on separate domains (including separate `*.vercel.app` domains),
configure both projects:

- **Login project:** Set `ALLOWED_REDIRECT_ORIGINS` to the exact PyqPoint website
  origin (scheme and hostname only, for example `https://pyqpoint.example.com`).
  Set `INTERNAL_API_SECRET` to a private random value of at least 32 characters.
- **PyqPoint website project:** Set `AUTH_SITE_URL` to this login deployment's
  origin, set `JWT_SECRET` to the same session-signing secret used by the login
  project, and set `INTERNAL_API_SECRET` to the same value as the login project.
  The website's SSO callback defaults to `/api/auth/callback`.

Set these variables in the production deployment environment, not in client-side
configuration. If the origin is not allowlisted or the secret is missing, sign-in
will stop and show a configuration error instead of retrying the redirect forever.

---

## 📁 Project Architecture

```
├── data/
├── scripts/
│   ├── test-engine.mjs           # Cryptographic algorithm & security test suite
│   └── verify-all.mjs            # End-to-end integration test runner
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── auth/
│   │   │   │   ├── google/route.ts      # Google OAuth token verification & linking
│   │   │   │   ├── logout/route.ts      # Session termination
│   │   │   │   ├── me/route.ts          # Session payload validation
│   │   │   │   ├── send-otp/route.ts    # Rate-limiting, hashing, dispatch
│   │   │   │   └── verify-otp/route.ts  # Timing-safe validation, user login, JWT cookie
│   │   │   └── dev/last-otp/route.ts    # Dev OTP stream for inspector
│   │   ├── globals.css           # Tailwind styling & animations
│   │   ├── layout.tsx            # Root layout with ToastProvider & DevInspector
│   │   └── page.tsx              # Main Login page orchestrator & tab switching
│   ├── components/
│   │   ├── Dashboard.tsx         # Post-login user profile dashboard & confetti
│   │   ├── DevInspector.tsx      # Real-time dev OTP drawer with 1-click auto-fill
│   │   ├── EmailAuth.tsx         # Email OTP input & submission
│   │   ├── GoogleAuth.tsx        # Official Google Sign-In button & OAuth flow
│   │   ├── Modal.tsx             # Terms & Conditions / Privacy Policy modals
│   │   ├── OtpInput.tsx          # 6-box input with paste, auto-focus & backspace
│   │   ├── OtpVerification.tsx   # Dedicated OTP screen with 30s countdown
│   │   ├── PhoneAuth.tsx         # Country code selector & phone input (India +91)
│   │   └── Toast.tsx             # Toast notification system
│   └── lib/
│       ├── countries.ts          # Country codes with India (+91) default
│       ├── crypto.ts             # HMAC-SHA256, timing-safe checks, JWT signing
│       ├── db.ts                 # MySQL queries, OTP rate limits, and user persistence
│       ├── email.ts              # Nodemailer transport & HTML email template
│       ├── sms.ts                # Twilio & Fast2SMS integration
│       └── types.ts              # TypeScript interfaces
├── .env.example
├── package.json
├── tailwind.config.ts
└── tsconfig.json
```
