import nodemailer from 'nodemailer';

export interface EmailSendResult {
  success: boolean;
  messageId?: string;
  error?: string;
  previewUrl?: string;
  devOtp?: string;
}

// In-memory dev log for inspectability
interface RecentDevMessage {
  id: string;
  to: string;
  type: 'email' | 'sms';
  otp: string;
  timestamp: string;
}

declare global {
  // eslint-disable-next-line no-var
  var __DEV_MESSAGES__: RecentDevMessage[] | undefined;
}

if (!global.__DEV_MESSAGES__) {
  global.__DEV_MESSAGES__ = [];
}

export function logDevMessage(to: string, type: 'email' | 'sms', otp: string) {
  if (
    process.env.NODE_ENV !== 'development' ||
    process.env.ENABLE_DEV_OTP_INSPECTOR !== 'true'
  ) {
    return;
  }

  const item: RecentDevMessage = {
    id: Math.random().toString(36).substring(2, 9),
    to,
    type,
    otp,
    timestamp: new Date().toLocaleTimeString(),
  };
  global.__DEV_MESSAGES__!.unshift(item);
  if (global.__DEV_MESSAGES__!.length > 20) {
    global.__DEV_MESSAGES__!.pop();
  }
}

export function getRecentDevMessages() {
  return global.__DEV_MESSAGES__ || [];
}

/**
 * Send 6-digit OTP to Email using Nodemailer (or fallback dev logger)
 */
export async function sendOtpEmail(to: string, otp: string): Promise<EmailSendResult> {
  let smtpHost = process.env.SMTP_HOST?.trim();
  // Auto-correct common typo 'smpt.gmail.com' -> 'smtp.gmail.com'
  if (smtpHost === 'smpt.gmail.com') {
    smtpHost = 'smtp.gmail.com';
  }
  const smtpPort = process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : 587;
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS ? process.env.SMTP_PASS.replace(/\s+/g, '').trim() : undefined;
  const emailFrom = process.env.EMAIL_FROM || (smtpUser ? `"AuthPulse Security" <${smtpUser}>` : '"AuthPulse Security" <security@authpulse.io>');

  if (process.env.NODE_ENV === 'development') {
    logDevMessage(to, 'email', otp);
    console.log(`\n======================================================`);
    console.log(`📧 [EMAIL OTP DISPATCH] To: ${to}`);
    console.log(`🔑 Verification Code: [ ${otp} ] (Valid for 5 mins)`);
    console.log(`======================================================\n`);
  }

  if (!smtpHost || !smtpUser || !smtpPass) {
    if (process.env.NODE_ENV === 'production') {
      return {
        success: false,
        error: 'Email delivery service is not configured on the server.',
      };
    }

    // Development fallback: SMTP not configured, return success with dev note
    return {
      success: true,
      messageId: `dev-${Date.now()}`,
      devOtp: otp,
    };
  }

  try {
    const isGmail = smtpHost.includes('gmail.com');
    const transporter = nodemailer.createTransport(
      isGmail
        ? {
          service: 'gmail',
          auth: {
            user: smtpUser,
            pass: smtpPass,
          },
        }
        : {
          host: smtpHost,
          port: smtpPort,
          secure: smtpPort === 465,
          auth: {
            user: smtpUser,
            pass: smtpPass,
          },
        }
    );

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Your AuthPulse Verification Code</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b; }
          .container { max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; padding: 36px 32px; box-shadow: 0 4px 12px rgba(0,0,0,0.05); }
          .header { text-align: center; margin-bottom: 28px; }
          .brand { display: inline-flex; align-items: center; gap: 8px; font-size: 22px; font-weight: 700; color: #4f46e5; }
          .title { font-size: 22px; font-weight: 700; color: #0f172a; margin: 16px 0 8px; }
          .subtitle { color: #64748b; font-size: 15px; margin: 0; }
          .otp-card { background: #f1f5f9; border: 2px dashed #cbd5e1; border-radius: 12px; padding: 20px; text-align: center; margin: 28px 0; }
          .otp-code { font-size: 38px; font-weight: 800; letter-spacing: 8px; color: #4338ca; font-family: monospace; }
          .expiry-note { font-size: 13px; color: #64748b; margin-top: 8px; }
          .security-callout { background: #fffbeb; border-left: 4px solid #f59e0b; padding: 12px 16px; border-radius: 6px; font-size: 13px; color: #92400e; margin: 20px 0; }
          .footer { text-align: center; font-size: 12px; color: #94a3b8; margin-top: 32px; border-top: 1px solid #f1f5f9; padding-top: 16px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <div class="brand">✦ AuthPulse</div>
            <h1 class="title">Verification Code</h1>
            <p class="subtitle">Use this one-time passcode (OTP) to securely sign in.</p>
          </div>
          <div class="otp-card">
            <div class="otp-code">${otp}</div>
            <div class="expiry-note">This code expires in <strong>5 minutes</strong>.</div>
          </div>
          <div class="security-callout">
            <strong>Security Alert:</strong> Never share this 6-digit code with anyone. AuthPulse staff will never ask for your verification code.
          </div>
          <p style="font-size: 14px; color: #475569; line-height: 1.5;">
            If you did not request this login code, you can safely ignore this email. Someone may have entered your email address by mistake.
          </p>
          <div class="footer">
            © ${new Date().getFullYear()} AuthPulse Security Inc. • All rights reserved.
          </div>
        </div>
      </body>
      </html>
    `;

    const info = await transporter.sendMail({
      from: emailFrom,
      to,
      subject: `${otp} is your AuthPulse verification code`,
      text: `Your AuthPulse verification code is: ${otp}. It expires in 5 minutes. Do not share this code with anyone.`,
      html: htmlContent,
    });

    return {
      success: true,
      messageId: info.messageId,
    };
  } catch (error: unknown) {
    console.error('Failed to send email via SMTP:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to send email OTP',
    };
  }
}
