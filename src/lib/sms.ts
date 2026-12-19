import { logDevMessage } from './email';

export interface SmsSendResult {
  success: boolean;
  messageId?: string;
  error?: string;
  devOtp?: string;
}

/**
 * Send 6-digit OTP to Phone Number via SMS Gateway / Twilio / Fast2SMS
 */
export async function sendOtpSms(phone: string, otp: string): Promise<SmsSendResult> {
  const twilioSid = process.env.TWILIO_ACCOUNT_SID;
  const twilioAuthToken = process.env.TWILIO_AUTH_TOKEN;
  const twilioPhone = process.env.TWILIO_PHONE_NUMBER;
  const fast2SmsKey = process.env.FAST2SMS_API_KEY;

  if (process.env.NODE_ENV === 'development') {
    logDevMessage(phone, 'sms', otp);
    console.log(`\n======================================================`);
    console.log(`📱 [SMS OTP DISPATCH] To: ${phone}`);
    console.log(`🔑 Verification Code: [ ${otp} ] (Valid for 5 mins)`);
    console.log(`💬 Message: "Your PYQPoint sign-in code is ${otp}. It expires in 5 minutes. Do not share it."`);
    console.log(`======================================================\n`);
  }

  let attemptedGateway = false;

  // Fast2SMS provider check (Common for India +91)
  if (fast2SmsKey && phone.startsWith('+91')) {
    attemptedGateway = true;
    try {
      const plainNumber = phone.replace('+91', '').trim();
      const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: fast2SmsKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          route: 'otp',
          variables_values: otp,
          numbers: plainNumber,
        }),
      });
      const data = await res.json();
      if (data.return) {
        return { success: true, messageId: data.request_id };
      }
    } catch (err) {
      console.warn('Fast2SMS gateway error:', err);
    }
  }

  // Twilio provider check
  if (twilioSid && twilioAuthToken && twilioPhone) {
    attemptedGateway = true;
    try {
      const basicAuth = Buffer.from(`${twilioSid}:${twilioAuthToken}`).toString('base64');
      const params = new URLSearchParams();
      params.append('To', phone);
      params.append('From', twilioPhone);
      params.append('Body', `Your PYQPoint sign-in code is ${otp}. It expires in 5 minutes. Do not share it.`);

      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        }
      );

      const twilioData = await res.json();
      if (res.ok) {
        return { success: true, messageId: twilioData.sid };
      } else {
        console.warn('Twilio SMS error:', twilioData);
      }
    } catch (err) {
      console.warn('Twilio fetch failed:', err);
    }
  }

  if (process.env.NODE_ENV === 'production' || attemptedGateway) {
    return {
      success: false,
      error: attemptedGateway
        ? 'Failed to deliver SMS OTP. Please try again.'
        : 'SMS delivery service is not configured on the server.',
    };
  }

  // Fallback in dev/local mode when SMS gateway is not configured
  return {
    success: true,
    messageId: `dev-sms-${Date.now()}`,
    devOtp: otp,
  };
}
