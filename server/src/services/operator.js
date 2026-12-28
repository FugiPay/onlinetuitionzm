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
import { feeDue, feeOverdue, feePauseDate, FEE_GRACE_DAYS } from './teacherFee.js';
import { HttpError } from '../utils.js';

export const REMINDER_LIMITS = { minDaysBetween: 3, maxPerStage: 2, maxPerDay: 20 };
const DAY = 86400000;
const first = (u) => String(u.name || '').trim().split(/\s+/)[0] || 'there';
const days = (d) => (d ? Math.floor((Date.now() - new Date(d).getTime()) / DAY) : null);

// ---------- Stages ----------

/** Where each teacher is in joining. Returns one entry per teacher, keyed by id. */
export async function teacherStages() {
  const teachers = await User.find({ role: 'teacher', deletedAt: null }).select('name teacherFeeWaivedAt teacherFeePaidAt teacherFeeDueAt teacherStatus verificationRequired emailVerifiedAt payout.subaccountId teacherChecks disabled createdAt updatedAt emailReminders signupSource').lean();
  const ids = teachers.map((t) => t._id);
  const [docs, tuitions, reminders, fees] = await Promise.all([
    TeacherDocument.aggregate([{ $match: { teacher: { $in: ids } } }, { $group: { _id: '$teacher', kinds: { $addToSet: '$kind' } } }]),
    Tutorial.aggregate([{ $match: { teacher: { $in: ids } } }, { $group: { _id: '$teacher', n: { $sum: 1 }, live: { $sum: { $cond: ['$published', 1, 0] } }, waiting: { $sum: { $cond: ['$readyToPublish', 1, 0] } }, students: { $sum: '$enrolledCount' } } }]),
    OperatorReminder.aggregate([{ $match: { user: { $in: ids } } }, { $sort: { createdAt: 1 } }, { $group: { _id: '$user', last: { $last: '$createdAt' }, lastTemplate: { $last: '$template' }, list: { $push: '$template' } } }]),
    Payment.aggregate([
      { $match: { user: { $in: ids }, purpose: 'teacher_onboarding' } },
      { $sort: { createdAt: 1 } },
      { $group: { _id: '$user', attempts: { $sum: 1 }, first: { $first: '$createdAt' }, last: { $last: '$createdAt' }, lastStatus: { $last: '$status' }, lastError: { $last: '$error.message' }, paid: { $max: { $cond: [{ $eq: ['$status', 'successful'] }, 1, 0] } } } },
    ]),
  ]);
  const feeOf = new Map(fees.map((d) => [String(d._id), d]));
  const kindsOf = new Map(docs.map((d) => [String(d._id), d.kinds]));
  const tuitionsOf = new Map(tuitions.map((d) => [String(d._id), d]));
  const remOf = new Map(reminders.map((d) => [String(d._id), d]));
  return teachers.map((t) => {
    const k = kindsOf.get(String(t._id)) || [];
    const hasNrc = k.includes('nrc');
    const hasQualification = k.includes('qualification') || k.includes('experience');
    const docsComplete = hasNrc && hasQualification;
    const c = t.teacherChecks || {};
    const checksDone = Boolean(c.nrc && c.qualification && c.call);
    const tu = tuitionsOf.get(String(t._id)) || { n: 0, live: 0, waiting: 0, students: 0 };
    // Since 1.28: sign up -> prepare a class -> send NRC -> NRC check and call (class goes live) -> payout -> students
    let stage;
    if (t.disabled) stage = 'blocked';
    else if (t.teacherStatus === 'rejected') stage = 'rejected';
    else if (t.teacherStatus === 'suspended') stage = 'suspended';
    else if (t.teacherStatus !== 'active' || !(c.nrc && c.call)) {
      stage = t.verificationRequired && !t.emailVerifiedAt ? 'email_unconfirmed' : !tu.n ? 'no_tuition_yet' : !hasNrc ? 'nrc_missing' : 'ready_for_review';
    } else if (!t.payout?.subaccountId) stage = 'approved_no_payout';
    else if (!tu.n) stage = 'no_tuition_yet';
    else if (!tu.students) stage = 'live_no_students';
    else stage = 'active';
    const r = remOf.get(String(t._id));
    const f = feeOf.get(String(t._id));
    return {
      // Onboarding-fee checkouts: started, abandoned (pending), failed or paid. A "pending" one older than a day was almost always abandoned.
      feePayment: f ? { attempts: f.attempts, firstStartedAt: f.first, lastStartedAt: f.last, lastStatus: f.lastStatus, lastError: f.lastError || null, paid: Boolean(f.paid) } : null,
      feeWaived: Boolean(t.teacherFeeWaivedAt),
      t, stage, docsComplete, checksDone, hasNrc, hasQualification,
      tuitions: { total: tu.n, live: tu.live, waitingForCheck: tu.waiting, students: tu.students },
      // Flags that don't block teaching at first
      qualificationMissing: !hasQualification && !c.qualification,
      feeDue: feeDue(t),
      feeOverdue: feeOverdue(t),
      feeDueSince: t.teacherFeeDueAt || null,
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
const askUs = () => `Questions? Reply to this email or write to ${config.contact.email}.`;
/** The "call us when you're ready" lines, shared by the site and the emails */
export const callUsText = () => {
  const c = config.contact;
  return `When you're ready, call us on ${c.phone}${c.callHours ? ` (${c.callHours})` : ''}${c.whatsapp ? `, or message us on WhatsApp at ${c.whatsapp}` : ''}. The call takes about 5 minutes: we check your NRC against your details and ask a little about your teaching, so please have your NRC at hand.`;
};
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
  prepare_first_class: {
    label: 'Prepare your first class',
    fits: (s) => s.stage === 'no_tuition_yet',
    subject: 'Set up your first class on onlinetuitionzm',
    mail: (user) => simpleEmail({
      name: first(user),
      intro: "Thanks for joining onlinetuitionzm as a teacher. You can set up your first class straight away: choose the subject and grade, your weekly class times and your price, and add your Zoom, Google Meet or Teams link. There's nothing to pay to start.",
      buttonText: 'Set up my first class',
      url: url('/teach/new'),
      outro: askUs(),
    }),
  },
  send_nrc: {
    label: 'Send your NRC so families can see your class',
    fits: (s) => s.stage === 'nrc_missing',
    subject: 'One step to make your class visible to families',
    mail: (user) => simpleEmail({
      name: first(user),
      intro: `Your class is ready. Families can see it as soon as we've checked your NRC and had a short phone call with you. Please upload a photo of your NRC from your teacher space (only our team can see it, and it's deleted 90 days after our check). ${callUsText()}`,
      buttonText: 'Upload my NRC',
      url: url('/dashboard'),
      outro: askUs(),
    }),
  },
  call_us: {
    label: 'Call us for your short check',
    fits: (s) => s.stage === 'ready_for_review' && !s.t.teacherChecks?.call,
    subject: 'Give us a quick call and your class goes live',
    mail: (user) => simpleEmail({
      name: first(user),
      intro: `Thanks for sending your NRC. The last step before families can see your class is a short phone call. ${callUsText()}`,
      buttonText: 'Open my teacher space',
      url: url('/dashboard'),
      outro: askUs(),
    }),
  },
  add_payout: {
    label: 'Add a payout account',
    fits: (s) => s.stage === 'approved_no_payout',
    subject: 'Add your payout account so students can pay you',
    mail: (user) => simpleEmail({
      name: first(user),
      intro: "You're approved to teach on onlinetuitionzm. Add your mobile money or bank account so student payments reach you. It only takes a minute.",
      buttonText: 'Add my payout account',
      url: url('/dashboard/payouts'),
      outro: askUs(),
    }),
  },
  send_qualification: {
    label: 'Send your qualification or proof of experience',
    fits: (s) => s.qualificationMissing && s.hasNrc && !['rejected', 'suspended', 'blocked', 'email_unconfirmed'].includes(s.stage),
    subject: 'Please send your qualification or proof of experience',
    mail: (user) => simpleEmail({
      name: first(user),
      intro: 'Thanks for sending your NRC. When you can, please also upload your teaching certificate, diploma or degree, or a letter or reference showing your teaching experience. Only our team can see it.',
      buttonText: 'Upload it',
      url: url('/dashboard'),
      outro: askUs(),
    }),
  },
  pay_fee: {
    label: 'Pay the onboarding fee',
    fits: (s) => s.feeDue,
    subject: 'Your onboarding fee is due',
    mail: (user) => {
      const when = feePauseDate(user)?.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Africa/Lusaka' });
      return simpleEmail({
        name: first(user),
        intro: `You have paying students on onlinetuitionzm, so the one-off onboarding fee of ${config.currency} ${config.teacherOnboardingFee} is now due.${FEE_GRACE_DAYS > 0 && when ? ` If it isn't paid by ${when}, your classes stop taking new students until it is. Students who have already paid keep all their classes.` : ''}`,
        buttonText: `Pay ${config.currency} ${config.teacherOnboardingFee}`,
        url: url('/dashboard/payments'),
        outro: askUs(),
      });
    },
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
