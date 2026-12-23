import Tutorial from '../models/Tutorial.js';
import Enrollment from '../models/Enrollment.js';
import User from '../models/User.js';
import ReminderLog from '../models/ReminderLog.js';
import { config } from '../config.js';
import { nowInSchoolTz } from './schedule.js';
import { sendSms } from './sms.js';
import { normalizeMobile } from '../utils.js';

const toMins = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

/** Finds sessions starting within the reminder window and texts students (or guardians) and teachers. */
export async function sendDueReminders(date = new Date()) {
  const lead = config.sms.reminderMinutes;
  if (!lead) return { sent: 0 };
  const now = nowInSchoolTz(date);
  const tutorials = await Tutorial.find({ published: true, 'schedule.day': now.day }).populate('teacher', 'name phone smsReminders');
  let sent = 0;

  for (const t of tutorials) {
    for (const slot of t.schedule) {
      const startsIn = toMins(slot.startTime) - now.minutes;
      if (slot.day !== now.day || startsIn <= 0 || startsIn > lead) continue;

      const enrollments = await Enrollment.find({ tutorial: t._id, status: 'active' }).select('student');
      const students = await User.find({ _id: { $in: enrollments.map((e) => e.student) }, disabled: false });
      const people = [
        ...students.map((s) => ({
          user: s,
          phone: s.guardianPhone || s.phone,
          text: `onlinetuitionzm: ${s.name.split(' ')[0]}'s "${t.title}" class starts at ${slot.startTime} today. Join from My space on onlinetuitionzm.`,
        })),
        { user: t.teacher, phone: t.teacher.phone, text: `onlinetuitionzm: your "${t.title}" class starts at ${slot.startTime} today (${enrollments.length} students).` },
      ];

      for (const p of people) {
        if (!p.user || p.user.smsReminders === false) continue;
        const to = normalizeMobile(p.phone, config.sms.country);
        // Claim the reminder first; a duplicate key means another run already handled it
        let log;
        try {
          log = await ReminderLog.create({ tutorial: t._id, user: p.user._id, sessionDate: now.date, startTime: slot.startTime, to, status: to ? 'sending' : 'skipped' });
        } catch (err) {
          if (err.code === 11000) continue;
          throw err;
        }
        if (!to) continue;
        try {
          await sendSms(to, p.text);
          log.status = 'sent';
          sent++;
        } catch (err) {
          log.status = 'failed';
          log.error = err.message;
        }
        await log.save();
      }
    }
  }
  return { sent };
}

export function startReminderLoop() {
  const run = () => {
    sendDueReminders().catch((err) => console.error('Reminder run failed', err));
    processRenewals().catch((err) => console.error('Renewal run failed', err));
  };
  run();
  return setInterval(run, 60_000);
}

/**
 * Monthly tutorials: text a renewal reminder a few days before access ends,
 * and expire enrollments once the grace period has passed (freeing the seat).
 */
export async function processRenewals(now = new Date()) {
  const grace = config.renewalGraceDays * 86400000;
  const expired = await Enrollment.find({ status: 'active', paidUntil: { $lt: new Date(now.getTime() - grace) } });
  for (const e of expired) {
    const res = await Enrollment.updateOne({ _id: e._id, status: 'active' }, { status: 'expired' });
    if (res.modifiedCount) await Tutorial.updateOne({ _id: e.tutorial, enrolledCount: { $gt: 0 } }, { $inc: { enrolledCount: -1 } });
  }

  const soon = new Date(now.getTime() + config.renewalReminderDays * 86400000);
  const due = await Enrollment.find({ status: 'active', paidUntil: { $gt: now, $lte: soon } })
    .populate('student', 'name phone guardianPhone smsReminders')
    .populate('tutorial', 'title price currency billing');
  for (const e of due) {
    if (!e.student || !e.tutorial || e.tutorial.billing !== 'monthly' || e.student.smsReminders === false) continue;
    const to = normalizeMobile(e.student.guardianPhone || e.student.phone, config.sms.country);
    const key = `renewal-${e.paidUntil.toISOString().slice(0, 10)}`;
    try {
      await ReminderLog.create({ tutorial: e.tutorial._id, user: e.student._id, sessionDate: key, startTime: 'renewal', to, status: to ? 'sending' : 'skipped' });
    } catch (err) {
      if (err.code === 11000) continue;
      throw err;
    }
    if (!to) continue;
    const text = `onlinetuitionzm: ${e.student.name.split(' ')[0]}'s "${e.tutorial.title}" month ends on ${e.paidUntil.toDateString()}. Renew (${e.tutorial.currency} ${e.tutorial.price}) from the tutorial page to keep the seat.`;
    await sendSms(to, text).then(
      () => ReminderLog.updateOne({ tutorial: e.tutorial._id, user: e.student._id, sessionDate: key, startTime: 'renewal' }, { status: 'sent' }),
      (err) => ReminderLog.updateOne({ tutorial: e.tutorial._id, user: e.student._id, sessionDate: key, startTime: 'renewal' }, { status: 'failed', error: err.message })
    );
  }
  return { expired: expired.length, reminded: due.length };
}
