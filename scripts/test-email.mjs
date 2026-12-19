import nodemailer from 'nodemailer';

const smtpHost = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
const smtpPort = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587;
const user = process.env.SMTP_USER?.trim();
const pass = process.env.SMTP_PASS?.replace(/\s+/g, '').trim();
const target = process.env.EMAIL_TEST_TO?.trim();

if (!user || !pass || !target) {
  console.error('Set SMTP_USER, SMTP_PASS, and EMAIL_TEST_TO before running this test.');
  process.exit(1);
}

const isGmail = smtpHost.includes('gmail.com');
const transporter = nodemailer.createTransport(
  isGmail
    ? { service: 'gmail', auth: { user, pass } }
    : { host: smtpHost, port: smtpPort, secure: smtpPort === 465, auth: { user, pass } }
);

try {
  console.log(`Verifying SMTP credentials for ${user}...`);
  await transporter.verify();
  console.log('SMTP credentials verified.');

  const configuredFrom = process.env.EMAIL_FROM?.trim();
  const fromAddress =
    configuredFrom?.match(/<([^<>]+)>/)?.[1]?.trim() ||
    (configuredFrom?.includes('@') ? configuredFrom : user);
  const info = await transporter.sendMail({
    from: { name: 'PYQPoint Security', address: fromAddress },
    to: target,
    subject: 'PYQPoint email delivery test',
    text: 'This is a test message to confirm that PYQPoint email delivery is configured.',
  });

  console.log('Test email sent successfully. Message ID:', info.messageId);
} catch (err) {
  console.error('SMTP test failed:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
