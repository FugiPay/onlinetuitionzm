import { Router } from 'express';
import Tutorial from '../models/Tutorial.js';
import Enrollment from '../models/Enrollment.js';
import Payment from '../models/Payment.js';
import User from '../models/User.js';
import { optionalAuth, requireAuth, requireTeacherCanPrepare, requireRole } from '../middleware/auth.js';
import { CHECKED_FILTER, feeOverdue, teacherChecked } from '../services/teacherFee.js';
import { createCheckout, newTxRef } from '../services/flutterwave.js';
import { config } from '../config.js';
import { HttpError, pick } from '../utils.js';
import { requireVerifiedEmail } from '../services/verification.js';
import { canRenew, endOfDay, nextPeriod } from '../services/billing.js';

const router = Router();
const EDITABLE = ['title', 'subject', 'gradeLevel', 'description', 'price', 'billing', 'capacity', 'schedule',
  'startDate', 'endDate', 'meetingLink', 'videos', 'published'];
const TEACHER_FIELDS = 'name subjects bio ratingAvg ratingCount';

// A paid tutorial can only be visible once the teacher has a payout account to settle to.
function assertCanPublish(tutorial, teacher) {
  const wantsLive = tutorial.published || tutorial.readyToPublish;
  // Families only see a class once the teacher is checked (NRC and a short call). Until then it waits, ready.
  // A paid class also waits for a payout account (since 1.31 it saves instead of failing, so new teachers aren't stopped).
  if (tutorial.published && (!teacherChecked(teacher) || (tutorial.price > 0 && !teacher.hasPayout()))) {
    tutorial.published = false;
    tutorial.readyToPublish = true;
  }
  if (!wantsLive) tutorial.readyToPublish = false;
}

/** Hide private fields unless the viewer is the teacher or an enrolled student. */
async function present(tutorial, user) {
  const t = tutorial.toObject();
  let access = 'none';
  let enrollment;
  if (user && String(t.teacher?._id ?? t.teacher) === String(user._id)) access = 'teacher';
  else if (user?.role === 'student') {
    const enr = await Enrollment.findOne({ student: user._id, tutorial: t._id });
    if (enr) {
      access = enr.status === 'active' ? 'enrolled' : enr.status;
      if (enr.paidUntil) enrollment = { paidUntil: enr.paidUntil, canRenew: t.billing === 'monthly' && enr.status === 'active' && canRenew(enr) };
    }
  }
  if (access !== 'teacher' && access !== 'enrolled') {
    delete t.meetingLink;
    t.videoCount = t.videos?.length ?? 0;
    t.videos = (t.videos || []).map((v) => ({ _id: v._id, title: v.title }));
  }
  return { ...t, access, enrollment };
}

// Browse published tutorials
router.get('/', async (req, res) => {
  const { subject, gradeLevel, q } = req.query;
  const filter = { published: true };
  if (subject) filter.subject = String(subject);
  if (gradeLevel) filter.gradeLevel = String(gradeLevel);
  if (q) filter.$text = { $search: String(q) };
  filter.teacher = { $in: await User.find(CHECKED_FILTER).distinct('_id') };
  const items = await Tutorial.find(filter)
    .select('-meetingLink -videos.url')
    .populate('teacher', TEACHER_FIELDS)
    .sort(req.query.sort === 'rating' ? { ratingAvg: -1, ratingCount: -1 } : { createdAt: -1 })
    .limit(100);
  res.json({ tutorials: items });
});

// Tutorials taught by the logged-in teacher
router.get('/mine', requireAuth, requireRole('teacher'), async (req, res) => {
  const items = await Tutorial.find({ teacher: req.user._id }).sort({ createdAt: -1 });
  res.json({ tutorials: items });
});

router.get('/:id', optionalAuth, async (req, res) => {
  const t = await Tutorial.findById(req.params.id).populate('teacher', TEACHER_FIELDS);
  if (!t) throw new HttpError(404, 'Tuition not found');
  if (!t.published && String(t.teacher._id) !== String(req.user?._id) && req.user?.role !== 'admin') {
    // A hidden class stays open to students already in it (and their parents)
    const students = req.user?.role === 'parent' ? req.user.children || [] : req.user ? [req.user._id] : [];
    const inIt = students.length && (await Enrollment.exists({ tutorial: t._id, student: { $in: students }, status: 'active' }));
    if (!inIt) throw new HttpError(404, 'Tuition not found');
  }
  res.json({ tutorial: await present(t, req.user) });
});

router.post('/', requireAuth, requireTeacherCanPrepare, async (req, res) => {
  const t = new Tutorial({
    ...pick(req.body, EDITABLE),
    teacher: req.user._id,
    currency: config.currency,
  });
  assertCanPublish(t, req.user);
  await t.save();
  res.status(201).json({ tutorial: t });
});

router.patch('/:id', requireAuth, requireTeacherCanPrepare, async (req, res) => {
  const t = await Tutorial.findOne({ _id: req.params.id, teacher: req.user._id });
  if (!t) throw new HttpError(404, 'Tuition not found');
  Object.assign(t, pick(req.body, EDITABLE));
  if (req.body.published === false) t.readyToPublish = false;
  assertCanPublish(t, req.user);
  await t.save();
  res.json({ tutorial: t });
});

// Students enrolled in one of my tutorials
router.get('/:id/students', requireAuth, requireRole('teacher'), async (req, res) => {
  const t = await Tutorial.findOne({ _id: req.params.id, teacher: req.user._id });
  if (!t) throw new HttpError(404, 'Tuition not found');
  const list = await Enrollment.find({ tutorial: t._id, status: 'active' })
    .populate('student', 'name email phone gradeLevel guardianName guardianPhone');
  res.json({ students: list.map((e) => ({ ...e.student.toObject(), enrolledAt: e.activatedAt })) });
});

// Student enrolls: returns a Flutterwave checkout link (or activates free tutorials)
router.post('/:id/enroll', requireAuth, requireRole('student', 'parent'), async (req, res) => {
  // Parents enroll (and pay for) one of their linked children
  let studentId = req.user._id;
  if (req.user.role === 'parent') {
    studentId = String(req.body.studentId || '');
    if (!req.user.children.some((c) => String(c) === studentId)) throw new HttpError(403, 'Choose one of your linked children');
  }
  const t = await Tutorial.findOne({ _id: req.params.id, published: true }).populate('teacher', 'name payout teacherStatus teacherChecks teacherFeeDueAt teacherFeePaidAt teacherFeeWaivedAt');
  if (!t || !teacherChecked(t.teacher)) throw new HttpError(404, 'Tuition not found');

  if (t.billing === 'term' && t.endDate && endOfDay(t.endDate) < new Date()) throw new HttpError(409, 'This course has ended');
  let enr = await Enrollment.findOne({ student: studentId, tutorial: t._id });
  const renewing = t.billing === 'monthly' && enr?.status === 'active' && canRenew(enr);
  if (enr?.status === 'active' && !renewing) {
    throw new HttpError(409, t.billing === 'monthly' && enr.paidUntil
      ? `Already paid until ${enr.paidUntil.toDateString()}. You can renew in the last week.`
      : req.user.role === 'parent' ? 'Your child is already enrolled' : 'You are already enrolled');
  }
  if (!renewing && t.enrolledCount >= t.capacity) throw new HttpError(409, 'This tuition is full');
  // Teacher's onboarding fee unpaid long after their first paying student: no new joiners (renewals still work)
  if (!renewing && enr?.status !== 'active' && feeOverdue(t.teacher)) throw new HttpError(409, "This tuition isn't taking new students right now. Please check back soon.");
  if (!enr) enr = await Enrollment.create({ student: studentId, tutorial: t._id });

  if (t.price === 0) {
    enr.status = 'active';
    enr.activatedAt = new Date();
    enr.paidUntil = undefined;
    await enr.save();
    await Tutorial.updateOne({ _id: t._id }, { $inc: { enrolledCount: 1 } });
    return res.json({ enrolled: true });
  }

  requireVerifiedEmail(req.user); // paid tuitions only: free tasters stay open
  const subaccountId = t.teacher.payout?.subaccountId;
  if (!subaccountId) throw new HttpError(409, "This teacher can't accept payments yet. Please try again later.");
  const commissionPercent = config.commissionPercent;
  const platformAmount = Math.round(t.price * commissionPercent) / 100;
  const payment = await Payment.create({
    user: req.user._id,
    purpose: 'enrollment',
    tutorial: t._id,
    enrollment: enr._id,
    teacher: t.teacher._id,
    amount: t.price,
    currency: t.currency,
    txRef: newTxRef('enr'),
    subaccountId,
    commissionPercent,
    platformAmount,
    teacherAmount: Math.round((t.price - platformAmount) * 100) / 100,
    billing: t.billing,
    ...(t.billing === 'monthly' && (() => { const p = nextPeriod(enr); return { periodStart: p.start, periodEnd: p.end }; })()),
    ...(t.billing === 'term' && { periodStart: t.startDate, periodEnd: endOfDay(t.endDate) }),
  });
  // A renewal keeps the current access; a new enrollment waits for payment
  if (!renewing) enr.status = 'pending_payment';
  enr.payment = payment._id;
  await enr.save();

  let link;
  try {
    link = await createCheckout({
      txRef: payment.txRef,
      amount: payment.amount,
      currency: payment.currency,
      customer: req.user,
      title: renewing ? 'onlinetuitionzm monthly renewal' : 'onlinetuitionzm enrollment',
      description: t.billing === 'monthly' ? `${t.title} (1 month)` : `${t.title} (${t.startDate.toDateString()} to ${t.endDate.toDateString()})`,
      meta: { purpose: 'enrollment', tutorialId: String(t._id) },
      subaccountId,
      commissionPercent,
    });
  } catch (err) {
    await Payment.updateOne({ _id: payment._id }, { status: 'failed', error: { message: String(err.message || err).slice(0, 500), at: new Date() } });
    console.error('Checkout failed:', err.message);
    throw new HttpError(502, "We couldn't open the payment page just now. Please try again in a few minutes, or message us if it keeps happening.");
  }

  res.json({ checkoutUrl: link });
});

export default router;
