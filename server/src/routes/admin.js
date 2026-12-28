import { Router } from 'express';
import User from '../models/User.js';
import { issueLinkToken } from '../services/authTokens.js';
import { sendEmailCheck } from '../services/verification.js';
import { resetUrl } from './auth.js';
import Tutorial from '../models/Tutorial.js';
import Payment from '../models/Payment.js';
import Enrollment from '../models/Enrollment.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { refundTransaction } from '../services/flutterwave.js';
import { config } from '../config.js';
import { HttpError } from '../utils.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const page = (req) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const skip = Math.max(0, (Number(req.query.page) || 1) - 1) * limit;
  return { limit, skip };
};

router.get('/stats', async (_req, res) => {
  const [roles, pendingTeachers, money, tutorials, activeEnrollments] = await Promise.all([
    User.aggregate([{ $group: { _id: '$role', n: { $sum: 1 } } }]),
    User.countDocuments({ role: 'teacher', teacherStatus: 'pending_approval' }),
    Payment.aggregate([
      { $match: { status: 'successful' } },
      {
        $group: {
          _id: '$purpose',
          gross: { $sum: '$amount' },
          platform: { $sum: { $ifNull: ['$platformAmount', '$amount'] } },
          teachers: { $sum: { $ifNull: ['$teacherAmount', 0] } },
          count: { $sum: 1 },
        },
      },
    ]),
    Tutorial.countDocuments({ published: true }),
    Enrollment.countDocuments({ status: 'active' }),
  ]);
  const byPurpose = Object.fromEntries(money.map((m) => [m._id, m]));
  const enr = byPurpose.enrollment || { gross: 0, platform: 0, teachers: 0, count: 0 };
  const onb = byPurpose.teacher_onboarding || { gross: 0, count: 0 };
  res.json({
    currency: config.currency,
    commissionPercent: config.commissionPercent,
    users: Object.fromEntries(roles.map((r) => [r._id, r.n])),
    pendingTeachers,
    publishedTutorials: tutorials,
    activeEnrollments,
    enrollmentRevenue: { gross: enr.gross, commission: enr.platform, teachers: enr.teachers, count: enr.count },
    onboardingRevenue: { gross: onb.gross, count: onb.count },
    platformEarnings: enr.platform + onb.gross,
  });
});

// Users (search + role filter)
router.get('/users', async (req, res) => {
  const { role, q, teacherStatus } = req.query;
  const filter = {};
  if (role) filter.role = String(role);
  if (teacherStatus) filter.teacherStatus = String(teacherStatus);
  if (q) {
    const rx = new RegExp(escapeRegex(String(q)), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  const { limit, skip } = page(req);
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);
  res.json({ total, users: users.map((u) => u.toPublic()) });
});

// Approve / reject / suspend a teacher
router.patch('/teachers/:id/status', async (req, res) => {
  const { status, note } = req.body;
  if (!['active', 'rejected', 'suspended'].includes(status)) throw new HttpError(400, 'Invalid status');
  const teacher = await User.findOne({ _id: req.params.id, role: 'teacher' });
  if (!teacher) throw new HttpError(404, 'Teacher not found');
  if (teacher.teacherStatus === 'pending_payment' && status === 'active') {
    // An admin may let a teacher in without the fee (waiveFee), e.g. early or invited teachers
    if (req.body.waiveFee !== true) throw new HttpError(409, 'This teacher has not paid the onboarding fee yet');
    teacher.teacherFeeWaivedAt = new Date();
  }
  teacher.teacherStatus = status;
  teacher.teacherReviewNote = status === 'active' ? undefined : String(note || '').slice(0, 500);
  await teacher.save();
  // A teacher who is no longer active can't sell tutorials
  if (status !== 'active') await Tutorial.updateMany({ teacher: teacher._id }, { published: false });
  res.json({ user: teacher.toPublic() });
});

// Block or unblock any account (not your own)
router.patch('/users/:id', async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) throw new HttpError(400, "You can't change your own account here");
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  if (typeof req.body.disabled === 'boolean') user.disabled = req.body.disabled;
  if (req.body.emailVerified === true && !user.emailVerifiedAt) user.emailVerifiedAt = new Date();
  await user.save();
  res.json({ user: user.toPublic() });
});

// Send the email-confirmation link again
router.post('/users/:id/resend-confirmation', async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  if (user.emailVerifiedAt) throw new HttpError(409, 'This email is already confirmed');
  await sendEmailCheck(user);
  res.json({ ok: true });
});

// Send it to every teacher who still hasn't confirmed (e.g. after emails failed for a while)
router.post('/teachers/resend-confirmations', async (_req, res) => {
  const teachers = await User.find({ role: 'teacher', verificationRequired: true, emailVerifiedAt: null, disabled: { $ne: true } }).limit(500);
  let sent = 0;
  let failed = 0;
  for (const t of teachers) {
    try { await sendEmailCheck(t); sent++; } catch (err) { failed++; console.error('Confirmation email failed:', t.email, err.message); }
  }
  res.json({ sent, failed });
});

// A one-time reset link to pass on to someone who can't get the email or SMS (valid 24 hours)
router.post('/users/:id/reset-link', async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  const token = await issueLinkToken(user._id, 'reset', 24 * 60);
  res.json({ url: resetUrl(token), expiresInHours: 24 });
});

router.get('/tutorials', async (req, res) => {
  const { limit, skip } = page(req);
  const filter = req.query.q ? { title: new RegExp(escapeRegex(String(req.query.q)), 'i') } : {};
  const [tutorials, total] = await Promise.all([
    Tutorial.find(filter).select('-meetingLink').populate('teacher', 'name email').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Tutorial.countDocuments(filter),
  ]);
  res.json({ total, tutorials });
});

router.patch('/tutorials/:id', async (req, res) => {
  const t = await Tutorial.findById(req.params.id);
  if (!t) throw new HttpError(404, 'Tuition not found');
  if (typeof req.body.published === 'boolean') t.published = req.body.published;
  await t.save();
  res.json({ tutorial: t });
});

router.get('/payments', async (req, res) => {
  const { status, purpose } = req.query;
  const filter = {};
  if (status) filter.status = String(status);
  if (purpose) filter.purpose = String(purpose);
  const { limit, skip } = page(req);
  const [payments, total] = await Promise.all([
    Payment.find(filter)
      .populate('user', 'name email')
      .populate('teacher', 'name')
      .populate('tutorial', 'title')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Payment.countDocuments(filter),
  ]);
  res.json({ total, payments });
});

// Full refund through Flutterwave; cancels the enrollment it paid for
router.post('/payments/:id/refund', async (req, res) => {
  const reason = String(req.body.reason || '').trim();
  if (!reason) throw new HttpError(400, 'Give a reason for the refund');
  const payment = await Payment.findOne({ _id: req.params.id, status: 'successful' });
  if (!payment) throw new HttpError(404, 'Only successful payments can be refunded');
  if (!payment.flwTransactionId) throw new HttpError(409, 'This payment has no Flutterwave transaction id');

  // Lock first so a double click can't refund twice
  const locked = await Payment.findOneAndUpdate(
    { _id: payment._id, status: 'successful', 'refund.at': { $exists: false } },
    { refund: { amount: payment.amount, reason, by: req.user._id, at: new Date(), flwStatus: 'requested' } },
    { returnDocument: 'after' }
  );
  if (!locked) throw new HttpError(409, 'A refund is already in progress for this payment');

  let result;
  try {
    result = await refundTransaction(payment.flwTransactionId, payment.amount, reason);
  } catch (err) {
    await Payment.updateOne({ _id: payment._id }, { $unset: { refund: 1 } });
    throw err;
  }
  locked.status = 'refunded';
  locked.refund.flwRefundId = String(result.id ?? '');
  locked.refund.flwStatus = result.status;
  await locked.save();

  if (locked.purpose === 'enrollment' && locked.enrollment) {
    const enr = await Enrollment.findOneAndUpdate(
      { _id: locked.enrollment, status: 'active' },
      { status: 'cancelled' },
      { returnDocument: 'after' }
    );
    if (enr) await Tutorial.updateOne({ _id: enr.tutorial, enrolledCount: { $gt: 0 } }, { $inc: { enrolledCount: -1 } });
  } else if (locked.purpose === 'teacher_onboarding') {
    await User.updateOne({ _id: locked.user }, { teacherStatus: 'pending_payment' });
    await Tutorial.updateMany({ teacher: locked.user }, { published: false });
  }
  res.json({ payment: locked });
});

export default router;
