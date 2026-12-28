import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import User from '../models/User.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import crypto from 'node:crypto';
import { ipKeyGenerator } from 'express-rate-limit';
import { HttpError, pick, normalizeMobile } from '../utils.js';
import { verifyGoogleCredential } from '../services/google.js';
import { config } from '../config.js';
import { sendEmail, simpleEmail } from '../services/email.js';
import { sendSms } from '../services/sms.js';
import { issueLinkToken, issueCode, findLinkToken, checkCode, consume } from '../services/authTokens.js';
import AuthToken from '../models/AuthToken.js';
import { checksAvailable, sendEmailCheck, sendPhoneCheck } from '../services/verification.js';
import { checkUnsubscribeToken } from '../services/operator.js';

const router = Router();
// Count attempts per visitor. Behind Render's proxies req.ip can be a proxy's address, so use the
// visitor's own address from the forwarding headers. Many Zambian mobile users share one address, so
// the sign-in limit is generous.
function visitorKey(req) {
  const fwd = String(req.headers['cf-connecting-ip'] || req.headers['true-client-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return ipKeyGenerator(fwd || req.ip || 'unknown');
}
const tooMany = { message: 'Too many attempts. Please wait 15 minutes and try again.' };
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 200, keyGenerator: visitorKey, message: tooMany, validate: { keyGeneratorIpFallback: false } });
const resetLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, keyGenerator: visitorKey, message: tooMany, validate: { keyGeneratorIpFallback: false } });
export const MIN_PASSWORD = 8;
const RESET_LINK_MINUTES = 60;
const RESET_CODE_MINUTES = 15;

/** Users whose phone number matches, however it was typed (0977…, +260 977…). */
export async function usersByPhone(input) {
  const digits = normalizeMobile(input, config.sms.country);
  if (!digits) return [];
  const last9 = digits.slice(-9).split('').join('\\D*');
  const candidates = await User.find({ phone: { $regex: `${last9}$` } });
  return candidates.filter((u) => normalizeMobile(u.phone, config.sms.country) === digits);
}

export const resetUrl = (token) => `${config.clientUrl}/reset-password?token=${encodeURIComponent(token)}`;

/** Checks the sign-up form (role, consent, guardian details) and returns the fields to save. */
function signupFields(body, { withPassword = true } = {}) {
  const { role } = body;
  if (!['student', 'teacher', 'parent'].includes(role)) throw new HttpError(400, 'Choose student, parent or teacher');
  const fields = ['name', 'email', 'phone'];
  if (withPassword) fields.push('password');
  if (role === 'student') fields.push('gradeLevel', 'guardianName', 'guardianPhone');
  if (role === 'teacher') fields.push('subjects', 'bio');
  const data = pick(body, fields);
  if (withPassword && (!data.password || data.password.length < MIN_PASSWORD)) throw new HttpError(400, `Password must be at least ${MIN_PASSWORD} characters`);
  if (body.acceptTerms !== true) throw new HttpError(400, 'Please agree to the Terms of Use and Privacy Policy');
  // The team calls every teacher before approval
  if (role === 'teacher' && String(data.phone || '').replace(/\D/g, '').length < 9) throw new HttpError(400, 'Please add your phone number. We call every teacher before approving them.');
  if (role === 'student') {
    if (!String(data.guardianName || '').trim() || !String(data.guardianPhone || '').trim()) {
      throw new HttpError(400, "Please add your parent or guardian's name and phone number");
    }
    if (body.guardianConsent !== true) throw new HttpError(400, 'A parent or guardian needs to agree before a student can join');
  }
  // Invite source (?from=code on the link they arrived from)
  const from = String(body.from || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
  if (from) data.signupSource = from;
  return { role, data };
}

router.post('/register', limiter, async (req, res) => {
  const { role, data } = signupFields(req.body);
  if (await User.exists({ email: String(data.email || '').toLowerCase() })) {
    throw new HttpError(409, 'An account with this email already exists');
  }
  const now = new Date();
  const user = await User.create({
    ...data,
    role,
    teacherStatus: role === 'teacher' ? 'pending_approval' : undefined,
    termsVersion: config.termsVersion,
    termsAcceptedAt: now,
    guardianConsentAt: role === 'student' ? now : undefined,
    verificationRequired: true,
  });
  await sendEmailCheck(user).catch((err) => console.error('Confirmation email failed:', err.message));
  res.status(201).json({ token: signToken(user), user: user.toPublic(), checks: checksAvailable() });
});

// Google sign-in and sign-up. Signs in whoever already has an account with that Google address;
// otherwise creates one when the sign-up form (role, consent) came with it.
router.post('/google', limiter, async (req, res) => {
  const g = await verifyGoogleCredential(req.body.credential);
  let user = await User.findOne({ $or: [{ googleId: g.sub }, { email: g.email }] }).select('+googleId');
  let created = false;
  if (!user) {
    if (!req.body.role) {
      throw new HttpError(404, `There's no onlinetuitionzm account for ${g.email} yet. Create one first.`);
    }
    const { role, data } = signupFields(req.body, { withPassword: false });
    const now = new Date();
    user = await User.create({
      ...data,
      name: String(data.name || '').trim() || g.name || g.email.split('@')[0],
      email: g.email,
      // No password yet: they can set one any time with "Forgot your password?"
      password: crypto.randomBytes(32).toString('base64url'),
      googleId: g.sub,
      emailVerifiedAt: now,
      role,
      teacherStatus: role === 'teacher' ? 'pending_approval' : undefined,
      termsVersion: config.termsVersion,
      termsAcceptedAt: now,
      guardianConsentAt: role === 'student' ? now : undefined,
      verificationRequired: true,
    });
    created = true;
  } else {
    if (user.disabled) throw new HttpError(403, 'This account has been suspended. Please contact onlinetuitionzm.');
    // Google has confirmed this address belongs to them
    if (!user.googleId) user.googleId = g.sub;
    if (!user.emailVerifiedAt) user.emailVerifiedAt = new Date();
    if (user.isModified()) await user.save();
  }
  res.status(created ? 201 : 200).json({ token: signToken(user), user: user.toPublic(), checks: checksAvailable(), created });
});

router.post('/login', limiter, async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: String(email || '').toLowerCase() }).select('+password');
  if (!user || !(await user.checkPassword(String(password || '')))) {
    throw new HttpError(401, 'Wrong email or password');
  }
  if (user.disabled) throw new HttpError(403, 'This account has been suspended. Please contact onlinetuitionzm.');
  res.json({ token: signToken(user), user: user.toPublic() });
});

// Forgotten password: an email link, or a 6-digit code by SMS. The answer never says whether an account exists.
router.post('/forgot-password', resetLimiter, async (req, res) => {
  const identifier = String(req.body.identifier || '').trim();
  if (!identifier) throw new HttpError(400, 'Enter your email address or phone number');
  if (identifier.includes('@')) {
    const user = await User.findOne({ email: identifier.toLowerCase() });
    if (user && !user.disabled) {
      const token = await issueLinkToken(user._id, 'reset', RESET_LINK_MINUTES);
      const mail = simpleEmail({
        name: user.name.split(' ')[0],
        intro: 'Someone (hopefully you) asked to reset your onlinetuitionzm password. Choose a new one with the button below.',
        buttonText: 'Choose a new password',
        url: resetUrl(token),
        outro: `This link works once and expires in ${RESET_LINK_MINUTES} minutes. If you didn't ask for it, you can ignore this email.`,
      });
      await sendEmail({ to: user.email, subject: 'Reset your onlinetuitionzm password', ...mail }).catch((err) => console.error('Reset email failed:', err.message));
    }
    return res.json({ ok: true, channel: 'email' });
  }
  const matches = await usersByPhone(identifier);
  const active = matches.filter((u) => !u.disabled);
  const to = normalizeMobile(identifier, config.sms.country);
  if (active.length === 1 && to) {
    const code = await issueCode(active[0]._id, 'reset', RESET_CODE_MINUTES);
    await sendSms(to, `onlinetuitionzm: your password reset code is ${code}. It expires in ${RESET_CODE_MINUTES} minutes. Don't share it with anyone.`)
      .catch((err) => console.error('Reset SMS failed:', err.message));
  } else if (active.length > 1 && to) {
    // A shared family number: we can't tell which account is meant
    await sendSms(to, 'onlinetuitionzm: more than one account uses this phone number, so please reset your password with your email address instead.')
      .catch((err) => console.error('Reset SMS failed:', err.message));
  }
  res.json({ ok: true, channel: 'sms' });
});

// Is this reset link still good? (lets the page say so before the user types a new password)
router.get('/reset-password/:token', resetLimiter, async (req, res) => {
  const t = await findLinkToken(req.params.token, 'reset');
  if (!t) throw new HttpError(410, 'This reset link has expired or was already used. Please ask for a new one.');
  const user = await User.findById(t.user);
  res.json({ ok: true, email: user?.email });
});

// Set a new password with an email link token, or a phone number + SMS code. Signs the user in.
router.post('/reset-password', resetLimiter, async (req, res) => {
  const password = String(req.body.password || '');
  if (password.length < MIN_PASSWORD) throw new HttpError(400, `Your new password must be at least ${MIN_PASSWORD} characters`);
  let token;
  if (req.body.token) {
    token = await findLinkToken(String(req.body.token), 'reset');
    if (!token) throw new HttpError(410, 'This reset link has expired or was already used. Please ask for a new one.');
  } else {
    const [user] = (await usersByPhone(req.body.phone)).filter((u) => !u.disabled);
    token = user && (await checkCode(user._id, 'reset', req.body.code));
    if (!token) throw new HttpError(400, 'That code is wrong or has expired. Check the SMS, or ask for a new code.');
  }
  if (!(await consume(token))) throw new HttpError(410, 'This reset was already used. Please ask for a new one.');
  const user = await User.findById(token.user);
  if (!user || user.disabled) throw new HttpError(403, 'This account has been suspended. Please contact onlinetuitionzm.');
  user.password = password;
  await user.save();
  await AuthToken.deleteMany({ user: user._id, purpose: 'reset' });
  res.json({ token: signToken(user), user: user.toPublic() });
});

// Change password while signed in. Other devices are signed out; this one gets a fresh sign-in.
router.post('/change-password', requireAuth, resetLimiter, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.checkPassword(String(currentPassword || '')))) throw new HttpError(400, 'Your current password is not right');
  if (String(newPassword || '').length < MIN_PASSWORD) throw new HttpError(400, `Your new password must be at least ${MIN_PASSWORD} characters`);
  user.password = String(newPassword);
  await user.save();
  res.json({ token: signToken(user), user: user.toPublic() });
});

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user.toPublic(), checks: checksAvailable() }));

// Sign-up checks: confirm email (link) and phone (SMS code)
router.post('/verify-email', resetLimiter, async (req, res) => {
  const t = await findLinkToken(String(req.body.token || ''), 'verify_email');
  if (!t) throw new HttpError(410, 'This confirmation link has expired or was already used. Sign in and ask for a new one from My space.');
  await consume(t);
  const user = await User.findByIdAndUpdate(t.user, { emailVerifiedAt: new Date() }, { returnDocument: 'after' });
  res.json({ ok: true, email: user?.email });
});

router.post('/verify-email/resend', requireAuth, resetLimiter, async (req, res) => {
  if (req.user.emailVerifiedAt) return res.json({ ok: true, already: true });
  await sendEmailCheck(req.user);
  res.json({ ok: true });
});

router.post('/verify-phone/send', requireAuth, resetLimiter, async (req, res) => {
  if (!checksAvailable().sms) throw new HttpError(503, "Text messages aren't switched on yet, so phone numbers can't be confirmed for now");
  await sendPhoneCheck(req.user);
  res.json({ ok: true });
});

router.post('/verify-phone', requireAuth, resetLimiter, async (req, res) => {
  const t = await checkCode(req.user._id, 'verify_phone', req.body.code);
  if (!t || !(await consume(t))) throw new HttpError(400, 'That code is wrong or has expired. Ask for a new one.');
  req.user.phoneVerifiedAt = new Date();
  await req.user.save();
  res.json({ user: req.user.toPublic() });
});

router.patch('/me', requireAuth, async (req, res) => {
  const fields = ['name', 'phone', 'smsReminders', 'emailOnMessage', 'emailReminders'];
  if (req.user.role === 'student') fields.push('gradeLevel', 'guardianName', 'guardianPhone');
  if (req.user.role === 'teacher') fields.push('subjects', 'bio');
  const oldPhone = req.user.phone;
  Object.assign(req.user, pick(req.body, fields));
  if (req.user.phone !== oldPhone) req.user.phoneVerifiedAt = undefined;
  await req.user.save();
  res.json({ user: req.user.toPublic() });
});

// One-click "stop these reminder emails" link (works without signing in)
router.post('/unsubscribe-reminders', resetLimiter, async (req, res) => {
  const { u, t } = req.body || {};
  if (!/^[a-f0-9]{24}$/i.test(String(u || '')) || !checkUnsubscribeToken(u, t)) throw new HttpError(400, 'This link is not valid');
  await User.updateOne({ _id: u }, { emailReminders: false });
  res.json({ ok: true });
});

export default router;
