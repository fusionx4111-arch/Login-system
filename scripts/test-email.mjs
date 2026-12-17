import nodemailer from 'nodemailer';

console.log('Testing Gmail SMTP connection and OTP delivery...');

const user = 'fusionx4111@gmail.com';
const pass = 'aiyddkcgmxszotnk';

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user,
    pass,
  },
});

try {
  console.log('1. Verifying SMTP credentials with Google Mail servers...');
  await transporter.verify();
  console.log('✅ Gmail SMTP credentials successfully verified by Google!');

  const target = 'spmchso@gmail.com';
  console.log('2. Sending a test AuthPulse OTP verification email to ' + target + '...');
  const testOtp = '749215';
  const info = await transporter.sendMail({
    from: '"AuthPulse Security" <fusionx4111@gmail.com>',
    to: target,
    subject: `${testOtp} is your AuthPulse verification code`,
    text: `Your AuthPulse verification code is: ${testOtp}. It expires in 5 minutes.`,
    html: `
      <div style="font-family: Arial, sans-serif; padding: 24px; max-width: 500px; border: 1px solid #e2e8f0; border-radius: 12px;">
        <h2 style="color: #4f46e5;">✦ AuthPulse Verification Code</h2>
        <p style="color: #475569;">Your 6-digit verification code is:</p>
        <div style="background: #f1f5f9; padding: 16px; border-radius: 8px; font-size: 32px; font-weight: bold; letter-spacing: 6px; text-align: center; color: #4338ca;">
          ${testOtp}
        </div>
        <p style="color: #64748b; font-size: 13px; margin-top: 16px;">This code expires in 5 minutes. Do not share this code with anyone.</p>
      </div>
    `,
  });

  console.log('✅ Verification email sent successfully!');
  console.log('Message ID:', info.messageId);
  console.log('Envelope:', info.envelope);
} catch (err) {
  console.error('❌ Gmail SMTP error:', err.message);
}
