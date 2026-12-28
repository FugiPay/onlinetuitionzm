import crypto from 'node:crypto';
import { config } from '../config.js';
import { HttpError } from '../utils.js';

export const MAX_DOC_BYTES = 4 * 1024 * 1024;
export const MAX_DOCS_PER_TEACHER = 6;
export const KEEP_DAYS_AFTER_DECISION = 90;

// DOCS_ENCRYPTION_KEY (any long random string) is best. Without it the key is derived from JWT_SECRET.
const hash = (s) => crypto.createHash('sha256').update(s).digest();
const mainKey = () => hash(process.env.DOCS_ENCRYPTION_KEY || `${config.jwtSecret}:teacher-docs`);
// Files saved before DOCS_ENCRYPTION_KEY was added used the JWT_SECRET key, so that one is tried too
const keys = () => [mainKey(), ...(process.env.DOCS_ENCRYPTION_KEY ? [hash(`${config.jwtSecret}:teacher-docs`)] : [])];

export function encrypt(buf) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', mainKey(), iv);
  const data = Buffer.concat([c.update(buf), c.final()]);
  return { data, iv, tag: c.getAuthTag() };
}

export function decrypt({ data, iv, tag }) {
  for (const k of keys()) {
    try {
      const d = crypto.createDecipheriv('aes-256-gcm', k, iv);
      d.setAuthTag(tag);
      return Buffer.concat([d.update(data), d.final()]);
    } catch { /* try the next key */ }
  }
  throw new HttpError(500, "This document can't be opened: the encryption key has changed since it was uploaded");
}

/** Checks the file really is a JPEG, PNG, WebP or PDF (by its first bytes, not its name). */
export function sniff(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  if (buf.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  return null;
}

export function checkUpload(buf) {
  if (!buf?.length) throw new HttpError(400, 'Choose a file to upload');
  if (buf.length > MAX_DOC_BYTES) throw new HttpError(413, 'That file is too big. Please upload a photo or PDF under 4 MB.');
  const mime = sniff(buf);
  if (!mime) throw new HttpError(415, 'Please upload a photo (JPG or PNG) or a PDF');
  return mime;
}
