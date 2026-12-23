import { config } from '../config.js';
import { HttpError, normalizeMobile } from '../utils.js';
import { issueLinkToken, issueCode } from './authTokens.js';
import { sendEmail, simpleEmail } from './email.js';
import { sendSms } from './sms.js';

export const EMAIL_LINK_HOURS = 48;
export const PHONE_CODE_MINUTES = 15;

/** Which checks can actually be delivered right now. With the 'log' providers nothing reaches people, so nothing is required. */
export const checksAvailable = () => ({ email: config.email.provider !== 'log', sms: config.sms.provider !== 'log' });

/** Must this user confirm their email before paying? Never for accounts made before v1.11, or while emails can't be sent. */
export const needsEmailCheck = (user) => Boolean(user.verificationRequired && !user.emailVerifiedAt && checksAvailable().email);

export function requireVerifiedEmail(user) {
  if (needsEmailCheck(user)) {
    throw new HttpError(403, `Please confirm your email address first. We sent a link to ${user.email}: check your inbox (and spam), or resend it from My space.`);
  }
}

export async function sendEmailCheck(user) {
  const token = await issueLinkToken(user._id, 'verify_email', EMAIL_LINK_HOURS * 60);
  const url = `${config.clientUrl}/verify-email?token=${encodeURIComponent(token)}`;
  const mail = simpleEmail({
    name: user.name.split(' ')[0],
    intro: 'Welcome to onlinetuitionzm! Please confirm this is your email address, so we can reach you about classes, payments and your account.',
    buttonText: 'Confirm my email',
    url,
    outro: `This link works for ${EMAIL_LINK_HOURS} hours. If you didn't create an account, you can ignore this email.`,
  });
  return sendEmail({ to: user.email, subject: 'Confirm your email for onlinetuitionzm', ...mail });
}

export async function sendPhoneCheck(user) {
  const to = normalizeMobile(user.phone, config.sms.country);
  if (!to) throw new HttpError(400, 'Add a valid mobile number in Settings first');
  const code = await issueCode(user._id, 'verify_phone', PHONE_CODE_MINUTES);
  try {
    await sendSms(to, `onlinetuitionzm: your phone confirmation code is ${code}. It expires in ${PHONE_CODE_MINUTES} minutes.`);
  } catch (err) {
    console.error('Phone check SMS failed:', err.message);
    throw new HttpError(502, "We couldn't send the text message just now. Please check the number and try again later.");
  }
}
