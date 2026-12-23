export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function pick(obj, keys) {
  const out = {};
  for (const k of keys) if (obj[k] !== undefined) out[k] = obj[k];
  return out;
}

const DIAL_CODES = { ZM: '260', GH: '233', KE: '254', UG: '256', RW: '250', TZ: '255', NG: '234', MW: '265', ZA: '27' };

/** 0977 123 456 -> 260977123456 (international format, no +). Returns null if invalid. */
export function normalizeMobile(input, country) {
  let digits = String(input || '').replace(/\D/g, '');
  const dial = DIAL_CODES[country];
  if (dial && digits.startsWith('0')) digits = dial + digits.slice(1);
  if (dial && !digits.startsWith(dial)) digits = dial + digits;
  return /^\d{10,15}$/.test(digits) ? digits : null;
}
