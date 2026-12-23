import crypto from 'node:crypto';
import AuthToken from '../models/AuthToken.js';

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
export const MAX_CODE_ATTEMPTS = 5;

/** New one-time link token. Replaces any unused one for the same purpose. Returns the raw token (only ever sent, never stored). */
export async function issueLinkToken(userId, purpose, minutes) {
  await AuthToken.deleteMany({ user: userId, purpose, usedAt: null });
  const raw = crypto.randomBytes(32).toString('base64url');
  await AuthToken.create({ user: userId, purpose, tokenHash: sha(raw), expiresAt: new Date(Date.now() + minutes * 60000) });
  return raw;
}

/** New 6-digit code. Replaces any unused one for the same purpose. */
export async function issueCode(userId, purpose, minutes) {
  await AuthToken.deleteMany({ user: userId, purpose, usedAt: null });
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await AuthToken.create({ user: userId, purpose, codeHash: sha(code), expiresAt: new Date(Date.now() + minutes * 60000) });
  return code;
}

/** Finds a live token by its raw link value, without using it up. */
export async function findLinkToken(raw, purpose) {
  if (!raw) return null;
  return AuthToken.findOne({ tokenHash: sha(raw), purpose, usedAt: null, expiresAt: { $gt: new Date() } });
}

/** Checks a code for one user. Counts wrong tries and gives up after MAX_CODE_ATTEMPTS. */
export async function checkCode(userId, purpose, code) {
  const t = await AuthToken.findOne({ user: userId, purpose, usedAt: null, codeHash: { $exists: true }, expiresAt: { $gt: new Date() } });
  if (!t || t.attempts >= MAX_CODE_ATTEMPTS) return null;
  if (t.codeHash !== sha(String(code || '').trim())) {
    await AuthToken.updateOne({ _id: t._id }, { $inc: { attempts: 1 } });
    return null;
  }
  return t;
}

/** Marks a token used; returns false if someone else used it first. */
export async function consume(token) {
  const r = await AuthToken.updateOne({ _id: token._id, usedAt: null }, { usedAt: new Date() });
  return r.modifiedCount === 1;
}
