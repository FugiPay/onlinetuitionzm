import 'dotenv/config';

import fs from 'node:fs';

const required = ['MONGO_URI', 'JWT_SECRET'];
for (const key of required) {
  if (!process.env[key]) {
    const hint = fs.existsSync('.env') ? `Add ${key} to server/.env.` : 'No server/.env file found: copy server/.env.example to server/.env and run the API from the server folder.';
    throw new Error(`Missing required setting ${key}. ${hint}`);
  }
}

const paymentsMock = process.env.PAYMENTS_MOCK === 'true';
if (paymentsMock && process.env.NODE_ENV === 'production') {
  throw new Error('PAYMENTS_MOCK must not be enabled in production');
}
if (!paymentsMock && !process.env.FLW_SECRET_KEY) {
  throw new Error('Set FLW_SECRET_KEY, or PAYMENTS_MOCK=true for local development');
}

if (process.env.SMS_PROVIDER === 'africastalking' && !(process.env.AT_USERNAME && process.env.AT_API_KEY)) {
  throw new Error("Set AT_USERNAME and AT_API_KEY for Africa's Talking SMS");
}

// Going live: refuse settings that only make sense on a developer's computer
if (process.env.NODE_ENV === 'production') {
  const problems = [];
  if ((process.env.JWT_SECRET || '').length < 32 || process.env.JWT_SECRET.startsWith('change-me')) problems.push('JWT_SECRET must be a long random string (32+ characters)');
  if (/_TEST-/.test(process.env.FLW_SECRET_KEY || '')) problems.push('FLW_SECRET_KEY is a Flutterwave TEST key: use your live secret key');
  if (!process.env.FLW_WEBHOOK_HASH || process.env.FLW_WEBHOOK_HASH.startsWith('a-random-secret')) problems.push('FLW_WEBHOOK_HASH must be set, and match the secret hash in the Flutterwave dashboard');
  if (!/^https:\/\//.test(process.env.CLIENT_URL || '')) problems.push('CLIENT_URL must be the https address of the website (e.g. https://onlinetuitionzm.web.app)');
  if (/127\.0\.0\.1|localhost/.test(process.env.MONGO_URI || '')) problems.push('MONGO_URI points at this computer: use your MongoDB Atlas connection string');
  if (problems.length) throw new Error(`Not ready for production:\n  - ${problems.join('\n  - ')}`);
}

if (process.env.EMAIL_PROVIDER === 'resend' && !process.env.RESEND_API_KEY) {
  throw new Error('Set RESEND_API_KEY to send emails with Resend, or EMAIL_PROVIDER=log');
}

const commission = Number(process.env.PLATFORM_COMMISSION_PERCENT ?? 10);
if (!(commission >= 0 && commission < 100)) throw new Error('PLATFORM_COMMISSION_PERCENT must be between 0 and 99');

const SAMPLE_CONTACTS = ['hello@onlinetuitionzm.example', 'hello@fugischool.example', '+260 000 000 000'];
const realValue = (v) => (v && !SAMPLE_CONTACTS.includes(v.trim()) ? v : '');

export const config = {
  port: Number(process.env.PORT) || 5050,
  mongoUri: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  clientUrl: (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, ''),
  // Extra website addresses allowed to call the API (comma separated), e.g. the firebaseapp.com address or your own domain
  corsOrigins: (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),
  currency: process.env.CURRENCY || 'ZMW',
  teacherOnboardingFee: Number(process.env.TEACHER_ONBOARDING_FEE ?? 100),
  // Share of each enrollment payment onlinetuitionzm keeps; the rest settles to the teacher
  // New teachers wait for an admin to approve them after paying the onboarding fee
  requireTeacherApproval: process.env.REQUIRE_TEACHER_APPROVAL !== 'false',
  commissionPercent: Number(process.env.PLATFORM_COMMISSION_PERCENT ?? 10),
  payoutCountry: process.env.PAYOUT_COUNTRY || 'ZM',
  // Mobile money providers teachers can be paid to, as CODE:Label pairs.
  // Confirm the codes for your country with Flutterwave; any mobile money
  // entries Flutterwave returns in its bank list are added automatically.
  mobileMoneyProviders: (process.env.MOBILE_MONEY_PROVIDERS ?? 'MTN:MTN Mobile Money,AIRTEL:Airtel Money,ZAMTEL:Zamtel Kwacha')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const [code, ...label] = s.split(':');
      return { code: code.trim(), name: (label.join(':') || code).trim() };
    }),
  flw: {
    secretKey: process.env.FLW_SECRET_KEY,
    webhookHash: process.env.FLW_WEBHOOK_HASH,
    baseUrl: 'https://api.flutterwave.com/v3',
  },
  paymentsMock,
  // Time zone the tutorial schedules are written in
  timezone: process.env.SCHOOL_TIMEZONE || 'Africa/Lusaka',
  // Live classes inside onlinetuitionzm (Daily.co). Without a key, classes use the teacher's meeting link.
  // Google sign-in: the OAuth "Web application" client ID from Google Cloud (public, not a secret)
  google: {
    clientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
    jwksUrl: process.env.GOOGLE_JWKS_URL || 'https://www.googleapis.com/oauth2/v3/certs',
  },
  daily: {
    apiKey: process.env.DAILY_API_KEY,
    baseUrl: process.env.DAILY_API_URL || 'https://api.daily.co/v1',
  },
  // Students can join this many minutes before a scheduled session starts
  // Class reminders by SMS: provider is 'africastalking' or 'log' (prints instead of sending)
  sms: {
    provider: process.env.SMS_PROVIDER || 'log',
    country: process.env.PAYOUT_COUNTRY || 'ZM',
    atUsername: process.env.AT_USERNAME,
    atApiKey: process.env.AT_API_KEY,
    atSenderId: process.env.AT_SENDER_ID || undefined,
    reminderMinutes: Number(process.env.REMINDER_MINUTES_BEFORE ?? 30),
  },
  // Emails (password reset, sign-up checks): 'resend' or 'log' (prints instead of sending)
  email: {
    provider: process.env.EMAIL_PROVIDER || (process.env.RESEND_API_KEY ? 'resend' : 'log'),
    resendApiKey: process.env.RESEND_API_KEY,
    resendUrl: process.env.RESEND_API_URL || 'https://api.resend.com',
    from: process.env.EMAIL_FROM || 'onlinetuitionzm <no-reply@fugipay.com>',
    replyTo: realValue(process.env.CONTACT_EMAIL) || 'hello@fugipay.com',
  },
  // Current version of the Terms of Use and Privacy Policy (shown in the footer; stored when someone agrees)
  termsVersion: '2026-12-28',
  // Monthly tutorials: days after the paid period before access stops, and when to send renewal reminders
  renewalGraceDays: Number(process.env.RENEWAL_GRACE_DAYS ?? 3),
  renewalReminderDays: Number(process.env.RENEWAL_REMINDER_DAYS ?? 3),
  joinEarlyMins: Number(process.env.JOIN_EARLY_MINUTES ?? 10),
  contact: {
    // FugiPay Technology Limited's contact details. Old sample values in an existing .env are ignored.
    email: realValue(process.env.CONTACT_EMAIL) || 'hello@fugipay.com',
    phone: realValue(process.env.CONTACT_PHONE) || '+260 572 253 599',
    address: process.env.CONTACT_ADDRESS || 'Lusaka, Zambia',
    company: process.env.COMPANY_NAME || 'FugiPay Technology Limited',
    // Optional, shown only when set: hours for the teacher check call (e.g. "Mon to Fri, 9:00 to 17:00")
    // and whether the number takes WhatsApp (CONTACT_WHATSAPP=true, or a different WhatsApp number)
    callHours: process.env.CONTACT_CALL_HOURS || '',
    whatsapp: process.env.CONTACT_WHATSAPP === 'true' ? (realValue(process.env.CONTACT_PHONE) || '+260 572 253 599') : (process.env.CONTACT_WHATSAPP && process.env.CONTACT_WHATSAPP !== 'false' ? process.env.CONTACT_WHATSAPP : ''),
  },
};
