import { config } from '../config.js';

export function addMonth(date) {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + 1);
  if (d.getUTCDate() < day) d.setUTCDate(0); // 31 Jan -> 28/29 Feb
  return d;
}

/** The period a new monthly payment covers: from now, or from the end of the current paid period. */
export function nextPeriod(enrollment, now = new Date()) {
  const start = enrollment?.paidUntil && enrollment.paidUntil > now ? enrollment.paidUntil : now;
  return { start, end: addMonth(start) };
}

/** Monthly enrollments can be renewed up to 7 days before they run out, or after. */
export function canRenew(enrollment, now = new Date()) {
  if (!enrollment?.paidUntil) return false;
  return enrollment.paidUntil.getTime() - now.getTime() <= 7 * 86400000;
}

/** Last moment of a course's end date (dates are stored at midnight UTC). */
export function endOfDay(date) {
  const d = new Date(date);
  d.setUTCHours(23, 59, 59, 999);
  return d;
}

export const graceMs = () => config.renewalGraceDays * 86400000;
