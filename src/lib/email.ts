import nodemailer from 'nodemailer';
import { join } from 'node:path';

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
  if (smtpHost === 'smpt.gmail.com') {
    smtpHost = 'smtp.gmail.com';
  }
  const smtpPort = process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : 587;
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS ? process.env.SMTP_PASS.replace(/\s+/g, '').trim() : undefined;
  const configuredFrom = process.env.EMAIL_FROM?.trim();
  const configuredAddress = configuredFrom?.match(/<([^<>]+)>/)?.[1]?.trim();
  const senderAddress = configuredAddress || (configuredFrom?.includes('@') ? configuredFrom : smtpUser);
  const emailFrom = senderAddress
    ? { name: 'PYQPoint Security', address: senderAddress }
    : 'PYQPoint Security';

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
      <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Your PYQPoint sign-in code</title>
      </head>
      <body style="margin:0;padding:24px;background-color:#f4f6fb;font-family:Arial,Helvetica,sans-serif;color:#172033;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e5e9f2;border-radius:12px;">
          <tr>
            <td style="padding:32px 28px;text-align:center;">
              <img src="cid:pyqpoint-logo" alt="PYQPoint logo" width="80" height="80" style="display:block;margin:0 auto 16px;object-fit:contain;">
              <p style="margin:0 0 24px;color:#4338ca;font-size:22px;font-weight:700;">PYQPoint</p>
              <h1 style="margin:0 0 10px;font-size:23px;line-height:1.3;color:#172033;">Your sign-in code</h1>
              <p style="margin:0;color:#586174;font-size:15px;line-height:1.6;">Enter this one-time code to securely sign in to your PYQPoint account.</p>
              <div style="margin:26px 0 14px;padding:18px 12px;background:#f5f7fc;border:1px solid #dfe4ef;border-radius:8px;color:#3730a3;font-family:Arial,Helvetica,sans-serif;font-size:36px;font-weight:700;letter-spacing:8px;">${otp}</div>
              <p style="margin:0;color:#586174;font-size:14px;">This code expires in <strong>5 minutes</strong>.</p>
              <p style="margin:24px 0 0;padding:12px 14px;background:#fff9e8;border-left:3px solid #e6a700;text-align:left;color:#594719;font-size:13px;line-height:1.5;">
                Never share this code. PYQPoint will never ask you to disclose it.
              </p>
              <p style="margin:22px 0 0;text-align:left;color:#586174;font-size:14px;line-height:1.6;">
                If you did not request this code, you can ignore this email. Your account remains secure.
              </p>
              <p style="margin:28px 0 0;padding-top:16px;border-top:1px solid #edf0f5;color:#8a93a3;font-size:12px;">
                This is an automated security email from PYQPoint.
              </p>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `;

    const info = await transporter.sendMail({
      from: emailFrom,
      to,
      subject: 'Your PYQPoint sign-in code',
      text: `Your PYQPoint sign-in code is ${otp}. It expires in 5 minutes. Never share this code with anyone. PYQPoint will never ask you to disclose it. If you did not request this code, you can ignore this email.`,
      html: htmlContent,
      attachments: [
        {
          filename: 'pyq-point-logo.png',
          path: join(process.cwd(), 'public', 'pyq-point-logo.png'),
          cid: 'pyqpoint-logo',
          contentDisposition: 'inline',
        },
      ],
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
