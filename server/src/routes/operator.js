import crypto from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import User from '../models/User.js';
import Enrollment from '../models/Enrollment.js';
import AdminLog from '../models/AdminLog.js';
import OperatorReminder from '../models/OperatorReminder.js';
import { getSetting, setSetting } from '../models/Setting.js';
import { HttpError } from '../utils.js';
import { days, first, parentStages, REMINDER_LIMITS, sendReminder, teacherStages, TEMPLATES } from '../services/operator.js';
import { needsYou } from '../services/needsYou.js';
import { FEE_GRACE_DAYS } from '../services/teacherFee.js';

/**
 * Operator access: a narrow key for an assistant that runs the daily follow-ups.
 * It can read counts and stages (no contact details, documents, notes or messages) and send
 * fixed-wording reminders to teachers. It can't approve, reject, refund, suspend, delete or edit anything,
 * and it is not an admin login. OPERATOR_KEY unset (or under 32 characters) = these routes don't exist.
 */
const router = Router();
const keyHash = () => crypto.createHash('sha256').update(process.env.OPERATOR_KEY || '').digest();
export const operatorKeySet = () => String(process.env.OPERATOR_KEY || '').length >= 32;

router.use((req, res, next) => {
  if (!operatorKeySet()) return res.status(404).json({ message: 'Not found' });
  next();
});
router.use(rateLimit({ windowMs: 60 * 1000, limit: 30, message: { message: 'Too many requests, slow down' }, standardHeaders: true, legacyHeaders: false }));
router.use(async (req, _res, next) => {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  const given = crypto.createHash('sha256').update(m ? m[1] : '').digest();
  if (!m || !crypto.timingSafeEqual(given, keyHash())) throw new HttpError(401, 'Wrong or missing operator key');
  if ((await getSetting('operator.enabled', false)) !== true) throw new HttpError(403, 'Operator access is switched off in Admin');
  await setSetting('operator.lastUsedAt', new Date());
  next();
});

const opLog = (action, { id, summary }) => AdminLog.create({ actor: 'Operator', action, targetType: id ? 'user' : undefined, targetId: id, summary }).catch((e) => console.error('Operator log failed:', e.message));

const TEACHER_STAGES = ['email_unconfirmed', 'no_tuition_yet', 'nrc_missing', 'ready_for_review', 'approved_no_payout', 'live_no_students', 'active', 'rejected', 'suspended', 'blocked'];

// New sign-ups per day (Lusaka time) by role, from ?since=YYYY-MM-DD (default: 14 days ago, at most 180 days)
async function signupsByDay(sinceParam) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(sinceParam || ''));
  let since = m ? new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00+02:00`) : new Date(Date.now() - 14 * 86400000);
  if (Number.isNaN(since.getTime())) throw new HttpError(400, 'since must be YYYY-MM-DD');
  const floor = new Date(Date.now() - 180 * 86400000);
  if (since < floor) since = floor;
  const rows = await User.aggregate([
    { $match: { createdAt: { $gte: since }, role: { $in: ['teacher', 'parent', 'student'] } } },
    { $group: { _id: { day: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Africa/Lusaka' } }, role: '$role' }, n: { $sum: 1 } } },
    { $sort: { '_id.day': 1 } },
  ]);
  const byDay = {};
  for (const r of rows) (byDay[r._id.day] ||= { teacher: 0, parent: 0, student: 0 })[r._id.role] = r.n;
  const totals = { teacher: 0, parent: 0, student: 0 };
  for (const d of Object.values(byDay)) for (const k of Object.keys(totals)) totals[k] += d[k];
  return { since: new Date(since.getTime() + 2 * 3600000).toISOString().slice(0, 10), timezone: 'Africa/Lusaka', byDay, totals };
}

router.get('/summary', async (req, res) => {
  const [stages, parents, studentsTotal, studentsEnrolled, ny, sentToday] = await Promise.all([
    teacherStages(),
    parentStages(),
    User.countDocuments({ role: 'student', deletedAt: null, disabled: { $ne: true } }),
    Enrollment.distinct('student', { status: 'active' }).then((x) => x.length),
    needsYou(),
    OperatorReminder.countDocuments({ createdAt: { $gte: new Date(Date.now() - 86400000) } }),
  ]);
  const signups = await signupsByDay(req.query.since);
  const teachers = Object.fromEntries(TEACHER_STAGES.map((s) => [s, { count: 0, people: [] }]));
  for (const s of stages) {
    const bucket = teachers[s.stage];
    bucket.count++;
    if (!['rejected', 'suspended', 'blocked'].includes(s.stage)) {
      bucket.people.push({
        id: s.t._id,
        firstName: first(s.t),
        stage: s.stage,
        daysInStage: days(s.t.updatedAt),
        daysSinceSignup: days(s.t.createdAt),
        nrcSent: s.hasNrc,
        qualificationMissing: s.qualificationMissing,
        tuitions: s.tuitions,
        feeDue: s.feeDue,
        feeOverdue: s.feeOverdue,
        feeDueSince: s.feeDueSince,
        checksDone: s.checksDone,
        remindersOff: s.t.emailReminders === false,
        lastReminder: s.lastReminder ? { template: s.lastReminder.template, daysAgo: days(s.lastReminder.at) } : null,
        remindersByTemplate: s.remindersByTemplate,
        source: s.t.signupSource || null,
        feePayment: s.feePayment,
        feeWaived: s.feeWaived,
      });
    }
  }
  const parentBuckets = {};
  for (const { p, stage } of parents) {
    parentBuckets[stage] ||= { count: 0, people: [] };
    parentBuckets[stage].count++;
    parentBuckets[stage].people.push({ id: p._id, firstName: first(p), stage, daysSinceSignup: days(p.createdAt) });
  }
  const sources = await User.aggregate([{ $match: { signupSource: { $exists: true, $ne: null }, deletedAt: null } }, { $group: { _id: { source: '$signupSource', role: '$role' }, n: { $sum: 1 } } }]);
  const bySource = {};
  for (const s of sources) (bySource[s._id.source] ||= {})[s._id.role] = s.n;
  res.json({
    generatedAt: new Date(),
    teachers,
    approvedButNotChecked: stages.filter((s) => s.t.teacherStatus === 'active' && !(s.t.teacherChecks?.nrc && s.t.teacherChecks?.call)).length, // shown in the pre-check stages; classes hidden
    feeGraceDays: FEE_GRACE_DAYS,
    parents: parentBuckets,
    students: { total: studentsTotal, enrolled: studentsEnrolled },
    adminQueue: {
      teachersReadyForReview: ny.teachersReady.length,
      refundsProcessing: ny.refundsProcessing.length,
      openMessageFlags: ny.openFlags,
      unansweredSupportChats: ny.unansweredSupport.length,
    },
    signups,
    signupsBySource: bySource,
    reminders: { sentLast24h: sentToday, limits: REMINDER_LIMITS, templates: Object.fromEntries(Object.entries(TEMPLATES).map(([k, v]) => [k, v.label])) },
    failedEmails: null, // not recorded yet
  });
});

// A batch: { items: [{ userId, template }], dryRun } -> one result per item (refusals included).
// Previews are checked against the same rules, but don't count towards the limits.
router.post('/reminders/batch', async (req, res) => {
  const { items, dryRun } = req.body || {};
  if (!Array.isArray(items) || !items.length || items.length > 20) throw new HttpError(400, 'Send 1 to 20 items');
  const results = [];
  for (const it of items) {
    try {
      if (!/^[a-f0-9]{24}$/i.test(String(it?.userId || ''))) throw new HttpError(400, 'Give a userId');
      const r = await sendReminder(it.userId, String(it.template || ''), { dryRun: dryRun === true });
      if (r.sent) await opLog('operator.reminder', { id: it.userId, summary: `Operator sent the "${TEMPLATES[it.template].label}" reminder to ${r.firstName}` });
      results.push({ userId: it.userId, ok: true, ...r });
    } catch (err) {
      results.push({ userId: it?.userId, template: it?.template, ok: false, status: err.status || 500, reason: err.status ? err.message : 'Something went wrong' });
    }
  }
  res.json({ dryRun: dryRun === true, results });
});

router.post('/reminders', async (req, res) => {
  const { userId, template, dryRun } = req.body || {};
  if (!userId || !/^[a-f0-9]{24}$/i.test(String(userId))) throw new HttpError(400, 'Give a userId');
  const result = await sendReminder(userId, String(template || ''), { dryRun: dryRun === true });
  if (result.sent) {
    await opLog('operator.reminder', { id: userId, summary: `Operator sent the "${TEMPLATES[template].label}" reminder to ${result.firstName}` });
  }
  res.json(result);
});

export default router;
