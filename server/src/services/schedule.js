import { config } from '../config.js';

/** Current weekday (0-6), YYYY-MM-DD and minutes-since-midnight in the school time zone. */
export function nowInSchoolTz(date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: config.timezone, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).map((p) => [p.type, p.value])
  );
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
  return { day, date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

const toMins = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

/** The slot that is live now (or opening within joinEarlyMins), if any. */
export function currentSlot(tutorial, date = new Date()) {
  const now = nowInSchoolTz(date);
  for (const s of tutorial.schedule || []) {
    if (s.day !== now.day) continue;
    const start = toMins(s.startTime);
    if (now.minutes >= start - config.joinEarlyMins && now.minutes < start + s.durationMins) {
      return { ...s.toObject?.() ?? s, sessionDate: now.date };
    }
  }
  return null;
}

/** Next upcoming slot start as a human hint, e.g. { day: 2, startTime: '16:00' } */
export function nextSlot(tutorial, date = new Date()) {
  const now = nowInSchoolTz(date);
  let best = null;
  for (const s of tutorial.schedule || []) {
    let delta = (s.day - now.day + 7) % 7 * 1440 + toMins(s.startTime) - now.minutes;
    if (delta < 0) delta += 7 * 1440;
    if (!best || delta < best.delta) best = { day: s.day, startTime: s.startTime, delta };
  }
  return best && { day: best.day, startTime: best.startTime, inMinutes: best.delta };
}
