import crypto from 'node:crypto';
import { config } from '../config.js';
import User from '../models/User.js';
import Tutorial from '../models/Tutorial.js';
import TeacherDocument from '../models/TeacherDocument.js';
import Enrollment from '../models/Enrollment.js';
import Payment from '../models/Payment.js';
import OperatorReminder from '../models/OperatorReminder.js';
import { sendEmail, simpleEmail } from './email.js';
import { sendEmailCheck } from './verification.js';
import { HttpError } from '../utils.js';

export const REMINDER_LIMITS = { minDaysBetween: 3, maxPerStage: 2, maxPerDay: 20 };
const DAY = 86400000;
const first = (u) => String(u.name || '').trim().split(/\s+/)[0] || 'there';
const days = (d) => (d ? Math.floor((Date.now() - new Date(d).getTime()) / DAY) : null);

// ---------- Stages ----------

/** Where each teacher is in joining. Returns one entry per teacher, keyed by id. */
export async function teacherStages() {
  const teachers = await User.find({ role: 'teacher', deletedAt: null }).select('name teacherFeeWaivedAt teacherStatus verificationRequired emailVerifiedAt payout.subaccountId teacherChecks disabled createdAt updatedAt emailReminders signupSource').lean();
  const ids = teachers.map((t) => t._id);
  const [docs, tuitions, reminders, fees] = await Promise.all([
    TeacherDocument.aggregate([{ $match: { teacher: { $in: ids } } }, { $group: { _id: '$teacher', kinds: { $addToSet: '$kind' } } }]),
    Tutorial.aggregate([{ $match: { teacher: { $in: ids } } }, { $group: { _id: '$teacher', n: { $sum: 1 } } }]),
    OperatorReminder.aggregate([{ $match: { user: { $in: ids } } }, { $sort: { createdAt: 1 } }, { $group: { _id: '$user', last: { $last: '$createdAt' }, lastTemplate: { $last: '$template' }, list: { $push: '$template' } } }]),
    Payment.aggregate([
      { $match: { user: { $in: ids }, purpose: 'teacher_onboarding' } },
      { $sort: { createdAt: 1 } },
      { $group: { _id: '$user', attempts: { $sum: 1 }, first: { $first: '$createdAt' }, last: { $last: '$createdAt' }, lastStatus: { $last: '$status' }, lastError: { $last: '$error.message' }, paid: { $max: { $cond: [{ $eq: ['$status', 'successful'] }, 1, 0] } } } },
    ]),
  ]);
  const feeOf = new Map(fees.map((d) => [String(d._id), d]));
  const kindsOf = new Map(docs.map((d) => [String(d._id), d.kinds]));
  const tuitionsOf = new Map(tuitions.map((d) => [String(d._id), d.n]));
  const remOf = new Map(reminders.map((d) => [String(d._id), d]));
  return teachers.map((t) => {
    const k = kindsOf.get(String(t._id)) || [];
    const docsComplete = k.includes('nrc') && (k.includes('qualification') || k.includes('experience'));
    const c = t.teacherChecks || {};
    const checksDone = Boolean(c.nrc && c.qualification && c.call);
    let stage;
    if (t.disabled) stage = 'blocked';
    else if (t.teacherStatus === 'rejected') stage = 'rejected';
    else if (t.teacherStatus === 'suspended') stage = 'suspended';
    else if (['pending_approval', 'pending_payment'].includes(t.teacherStatus)) {
      stage = t.verificationRequired && !t.emailVerifiedAt ? 'email_unconfirmed' : docsComplete ? 'ready_for_review' : 'documents_missing';
    } else if (t.teacherStatus === 'awaiting_fee') stage = 'approved_fee_unpaid';
    else if (!t.payout?.subaccountId) stage = 'approved_no_payout';
    else if (!tuitionsOf.get(String(t._id))) stage = 'approved_no_tuition';
    else stage = 'active';
    const r = remOf.get(String(t._id));
    const f = feeOf.get(String(t._id));
    return {
      // Onboarding-fee checkouts: started, abandoned (pending), failed or paid. A "pending" one older than a day was almost always abandoned.
      feePayment: f ? { attempts: f.attempts, firstStartedAt: f.first, lastStartedAt: f.last, lastStatus: f.lastStatus, lastError: f.lastError || null, paid: Boolean(f.paid) } : null,
      feeWaived: Boolean(t.teacherFeeWaivedAt),
      t, stage, docsComplete, checksDone,
      // Approved before the checks began, and hasn't sent documents yet
      olderApprovedMissingDocs: t.teacherStatus === 'active' && !checksDone && !docsComplete,
      lastReminder: r ? { at: r.last, template: r.lastTemplate } : null,
      remindersByTemplate: r ? r.list.reduce((m, x) => ({ ...m, [x]: (m[x] || 0) + 1 }), {}) : {},
    };
  });
}

/** Parents: signed up, linked a child, child enrolled */
export async function parentStages() {
  const parents = await User.find({ role: 'parent', deletedAt: null, disabled: { $ne: true } }).select('name children createdAt').lean();
  const childIds = parents.flatMap((p) => p.children || []);
  const enrolled = new Set((await Enrollment.distinct('student', { student: { $in: childIds }, status: 'active' })).map(String));
  return parents.map((p) => {
    const kids = (p.children || []).map(String);
    const stage = !kids.length ? 'no_child_linked' : kids.some((k) => enrolled.has(k)) ? 'child_enrolled' : 'child_not_enrolled';
    return { p, stage };
  });
}

// ---------- Reminder templates (fixed wording; the operator can't change it) ----------

const url = (path) => `${config.clientUrl}${path}`;
export const TEMPLATES = {
  email_unconfirmed: {
    label: 'Confirm your email',
    fits: (s) => s.stage === 'email_unconfirmed',
    // Uses the normal confirmation email, with a fresh link
    send: (user) => sendEmailCheck(user),
    preview: (user) => ({
      subject: 'Confirm your email for onlinetuitionzm',
      text: `The site's standard email-confirmation message to ${first(user)}, with a fresh 48-hour link. Same wording as at sign-up.`,
    }),
  },
  documents_missing: {
    label: 'Upload your documents',
    fits: (s) => s.stage === 'documents_missing' || s.olderApprovedMissingDocs,
    subject: 'Please upload your documents to onlinetuitionzm',
    mail: (user) => simpleEmail({
      name: first(user),
      intro: 'We check every teacher before they teach on onlinetuitionzm. Please upload a photo of your NRC and a qualification or proof of teaching experience from your teacher space. Then our team has a short call with you, and you pay the onboarding fee only once you are approved. Only our team can see your documents, and they are deleted 90 days after our decision.',
      buttonText: 'Upload my documents',
      url: url('/dashboard'),
      outro: `Questions? Reply to this email or write to ${config.contact.email}.`,
    }),
  },
  approved_fee_unpaid: {
    label: 'Pay the fee to start teaching',
    fits: (s) => s.stage === 'approved_fee_unpaid',
    subject: "You're approved: one last step to teach on onlinetuitionzm",
    mail: (user) => simpleEmail({
      name: first(user),
      intro: `Your application to teach on onlinetuitionzm is approved. The last step is the one-off onboarding fee of ${config.currency} ${config.teacherOnboardingFee}, by mobile money or card. As soon as it's paid, you can create tuitions and take students.`,
      buttonText: 'Pay the fee and get started',
      url: url('/dashboard'),
      outro: `If the payment didn't go through, or you have questions, reply to this email or write to ${config.contact.email}.`,
    }),
  },
  approved_no_payout: {
    label: 'Add a payout account',
    fits: (s) => s.stage === 'approved_no_payout',
    subject: 'Add your payout account so students can pay you',
    mail: (user) => simpleEmail({
      name: first(user),
      intro: "You're approved to teach on onlinetuitionzm. Add your mobile money or bank account so student payments reach you. It only takes a minute.",
      buttonText: 'Add my payout account',
      url: url('/dashboard/payouts'),
      outro: `Questions? Reply to this email or write to ${config.contact.email}.`,
    }),
  },
  approved_no_tuition: {
    label: 'Create your first tuition',
    fits: (s) => s.stage === 'approved_no_tuition',
    subject: 'Create your first tuition on onlinetuitionzm',
    mail: (user) => simpleEmail({
      name: first(user),
      intro: "Your teacher account is ready. Create your first tuition so students and parents can find you and join:",
      steps: ['Choose the subject and grade.', 'Set your weekly class times and your price.', 'Add your Zoom, Google Meet or Teams link, then share your tuition page.'],
      buttonText: 'Create my first tuition',
      url: url('/teach/new'),
      outro: `Questions? Reply to this email or write to ${config.contact.email}.`,
    }),
  },
};

export const unsubscribeToken = (userId) => crypto.createHmac('sha256', `${config.jwtSecret}:reminders`).update(String(userId)).digest('base64url').slice(0, 32);
export function checkUnsubscribeToken(userId, token) {
  const a = Buffer.from(unsubscribeToken(userId));
  const b = Buffer.from(String(token || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function withUnsubscribe(mail, user) {
  const link = url(`/unsubscribe?u=${user._id}&t=${unsubscribeToken(user._id)}`);
  return {
    text: `${mail.text}\n\nDon't want these reminders? ${link}`,
    html: mail.html.replace(/<\/div>$/, `<p style="font-size:12px;color:#4b5d58"><a href="${link}" style="color:#4b5d58">Stop these reminder emails</a></p></div>`),
  };
}

/**
 * Checks the rules and sends one reminder (or, with dryRun, says what would happen).
 * Throws HttpError with a plain reason when it's refused.
 */
export async function sendReminder(userId, template, { dryRun = false } = {}) {
  const tpl = TEMPLATES[template];
  if (!tpl) throw new HttpError(400, `Unknown template. Use one of: ${Object.keys(TEMPLATES).join(', ')}`);
  const user = await User.findOne({ _id: userId, role: 'teacher', deletedAt: null });
  if (!user) throw new HttpError(404, 'No teacher with that id');
  if (user.disabled) throw new HttpError(409, 'This account is blocked');
  if (user.emailReminders === false) throw new HttpError(409, 'This teacher turned reminder emails off');
  const s = (await teacherStages()).find((x) => String(x.t._id) === String(user._id));
  if (!tpl.fits(s)) throw new HttpError(409, `This teacher is now at "${s.stage}", so "${template}" doesn't fit`);
  if (s.lastReminder && Date.now() - new Date(s.lastReminder.at).getTime() < REMINDER_LIMITS.minDaysBetween * DAY) {
    throw new HttpError(429, `A reminder went to this teacher less than ${REMINDER_LIMITS.minDaysBetween} days ago`);
  }
  if ((s.remindersByTemplate[template] || 0) >= REMINDER_LIMITS.maxPerStage) {
    throw new HttpError(429, `This teacher already had ${REMINDER_LIMITS.maxPerStage} "${template}" reminders`);
  }
  const today = await OperatorReminder.countDocuments({ createdAt: { $gte: new Date(Date.now() - DAY) } });
  if (today >= REMINDER_LIMITS.maxPerDay) throw new HttpError(429, `The limit of ${REMINDER_LIMITS.maxPerDay} reminders in 24 hours is reached`);

  const preview = tpl.preview
    ? tpl.preview(user)
    : { subject: tpl.subject, text: `${tpl.mail(user).text}\n\nDon't want these reminders? [one-click stop link]` };
  if (dryRun) return { dryRun: true, wouldSend: true, template, stage: s.stage, firstName: first(user), ...preview };
  if (tpl.send) await tpl.send(user);
  else await sendEmail({ to: user.email, subject: tpl.subject, ...withUnsubscribe(tpl.mail(user), user) });
  await OperatorReminder.create({ user: user._id, template });
  return { sent: true, template, stage: s.stage, firstName: first(user), remindersLeftToday: REMINDER_LIMITS.maxPerDay - today - 1 };
}

export { days, first };
