import { createRemoteJWKSet, jwtVerify } from 'jose';
import { config } from '../config.js';
import { HttpError } from '../utils.js';

let jwks;

export const googleEnabled = () => Boolean(config.google.clientId);

/** Checks a Google sign-in credential (an ID token) and returns the person's Google details. */
export async function verifyGoogleCredential(credential) {
  if (!googleEnabled()) throw new HttpError(404, 'Google sign-in is not switched on');
  if (!credential || typeof credential !== 'string') throw new HttpError(400, 'Google sign-in did not finish. Please try again.');
  jwks ||= createRemoteJWKSet(new URL(config.google.jwksUrl));
  let payload;
  try {
    ({ payload } = await jwtVerify(credential, jwks, {
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: config.google.clientId,
    }));
  } catch {
    throw new HttpError(401, 'Google sign-in could not be confirmed. Please try again.');
  }
  if (!payload.email || payload.email_verified !== true) {
    throw new HttpError(400, 'Your Google account email is not confirmed yet, so it cannot be used here.');
  }
  return { sub: String(payload.sub), email: String(payload.email).toLowerCase(), name: payload.name || '' };
}
