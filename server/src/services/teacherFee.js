import { config } from '../config.js';
import User from '../models/User.js';
import Payment from '../models/Payment.js';
import Tutorial from '../models/Tutorial.js';
import { sendEmail, simpleEmail } from './email.js';

/**
 * Since 1.28 (Anthony, 2026-12-28): the ZMW 100 onboarding fee is due once a teacher's first student pays.
 * If it's still unpaid FEE_GRACE_DAYS later, their classes stop taking NEW students; students who already
 * paid keep every class they paid for, and renewals still work.
 */
/** Families can see and reach a teacher only when they're approved AND an admin has ticked NRC seen and call done */
export const teacherChecked = (t) => Boolean(t && t.teacherStatus === 'active' && t.teacherChecks?.nrc && t.teacherChecks?.call);
export const CHECKED_FILTER = { role: 'teacher', teacherStatus: 'active', 'teacherChecks.nrc': true, 'teacherChecks.call': true, disabled: { $ne: true } };

export const FEE_GRACE_DAYS = Number(process.env.TEACHER_FEE_GRACE_DAYS || 30);
const DAY = 86400000;

export const feeSettled = (t) => Boolean(t.teacherFeePaidAt || t.teacherFeeWaivedAt);
export const feeDue = (t) => Boolean(t.teacherFeeDueAt && !feeSettled(t));
export const feeOverdue = (t) => feeDue(t) && FEE_GRACE_DAYS > 0 && Date.now() - new Date(t.teacherFeeDueAt).getTime() > FEE_GRACE_DAYS * DAY;
export const feePauseDate = (t) => (t.teacherFeeDueAt ? new Date(new Date(t.teacherFeeDueAt).getTime() + FEE_GRACE_DAYS * DAY) : null);

/** Called when a student's payment for this teacher's tuition succeeds */
export async function markFeeDueOnFirstStudent(teacherId) {
  const t = await User.findOneAndUpdate(
    { _id: teacherId, role: 'teacher', teacherFeeDueAt: null, teacherFeePaidAt: null, teacherFeeWaivedAt: null },
    { teacherFeeDueAt: new Date() },
    { returnDocument: 'after' }
  );
  if (!t) return;
  try {
    const when = feePauseDate(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Africa/Lusaka' });
    const mail = simpleEmail({
      name: t.name.split(' ')[0],
      intro: `Congratulations, your first student has paid for your tuition on onlinetuitionzm! The one-off onboarding fee of ${config.currency} ${config.teacherOnboardingFee} is now due. Please pay it by ${when}. After that date your classes stop taking new students until it's paid. Students who have already paid keep all their classes.`,
      buttonText: `Pay ${config.currency} ${config.teacherOnboardingFee}`,
      url: `${config.clientUrl}/dashboard/payments`,
      outro: `Questions? Reply to this email or write to ${config.contact.email}.`,
    });
    await sendEmail({ to: t.email, subject: 'Your first student has paid: the onboarding fee is now due', ...mail });
    await User.updateOne({ _id: t._id }, { teacherFeeEmailAt: new Date() });
  } catch (err) {
    console.error('Fee-due email failed:', err.message);
  }
}

/** Startup: fill teacherFeePaidAt for teachers who paid before 1.28 */
export async function backfillFeePaid() {
  const paid = await Payment.find({ purpose: 'teacher_onboarding', status: 'successful' }).select('user paidAt createdAt').lean();
  let n = 0;
  for (const p of paid) {
    const r = await User.updateOne({ _id: p.user, teacherFeePaidAt: null }, { teacherFeePaidAt: p.paidAt || p.createdAt });
    n += r.modifiedCount;
  }
  if (n) console.log(`Fee update: marked ${n} teacher(s) as having paid the onboarding fee.`);
}

/**
 * Make a checked teacher's waiting classes live (1.31). A paid class needs a payout account first,
 * so without one only the free classes go live; the paid ones keep waiting until the account is added.
 * Returns how many went live.
 */
export async function publishWaiting(teacher) {
  if (!teacherChecked(teacher)) return 0;
  const filter = { teacher: teacher._id, readyToPublish: true };
  if (!teacher.payout?.subaccountId) filter.price = { $lte: 0 };
  return (await Tutorial.updateMany(filter, { published: true, readyToPublish: false })).modifiedCount;
}
