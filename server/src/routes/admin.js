import { Router } from 'express';
import User from '../models/User.js';
import { issueLinkToken } from '../services/authTokens.js';
import { sendEmailCheck } from '../services/verification.js';
import { sendTeacherApproved, sendTeacherDecision } from '../services/teacherEmails.js';
import TeacherDocument from '../models/TeacherDocument.js';
import { getSetting, setSetting } from '../models/Setting.js';
import { needsYou } from '../services/needsYou.js';
import { operatorKeySet } from './operator.js';
import { KEEP_DAYS_AFTER_DECISION } from '../services/teacherDocs.js';
import { resetUrl } from './auth.js';
import Tutorial from '../models/Tutorial.js';
import { publishWaiting } from '../services/teacherFee.js';
import Payment from '../models/Payment.js';
import Enrollment from '../models/Enrollment.js';
import AdminLog from '../models/AdminLog.js';
import AuthToken from '../models/AuthToken.js';
import Attempt from '../models/Attempt.js';
import Attendance from '../models/Attendance.js';
import Review from '../models/Review.js';
import crypto from 'node:crypto';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { refundTransaction } from '../services/flutterwave.js';
import { config } from '../config.js';
import { HttpError } from '../utils.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));

/** Records an admin action for the activity log. Never blocks the action itself. */
export async function logAdmin(req, action, { type, id, summary } = {}) {
  try {
    await AdminLog.create({ admin: req.user._id, action, targetType: type, targetId: id, summary });
  } catch (err) {
    console.error('Admin log failed:', err.message);
  }
}

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const page = (req) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const skip = Math.max(0, (Number(req.query.page) || 1) - 1) * limit;
  return { limit, skip };
};

router.get('/stats', async (_req, res) => {
  const [roles, pendingTeachers, money, tutorials, activeEnrollments] = await Promise.all([
    User.aggregate([{ $match: { deletedAt: null } }, { $group: { _id: '$role', n: { $sum: 1 } } }]),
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
  const { status } = req.query;
  if (status === 'suspended') Object.assign(filter, { disabled: true, deletedAt: null });
  else if (status === 'deleted') filter.deletedAt = { $ne: null };
  else if (status === 'unconfirmed') Object.assign(filter, { verificationRequired: true, emailVerifiedAt: null, deletedAt: null });
  else if (status !== 'all') filter.deletedAt = null; // deleted accounts are hidden unless asked for
  if (q) {
    const rx = new RegExp(escapeRegex(String(q)), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
    // Phone numbers in any format: "0977 123 456", "+260977123456" and "977123456" all match
    const digits = String(q).replace(/\D/g, '').replace(/^(260|0)/, '');
    if (digits.length >= 6) filter.$or.push({ phone: new RegExp(digits.split('').join('\\D*')) }, { guardianPhone: new RegExp(digits.split('').join('\\D*')) });
  }
  const { limit, skip } = page(req);
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);
  let extra = {};
  const teachers = users.filter((u) => u.role === 'teacher');
  if (teachers.length) {
    const ids = teachers.map((u) => u._id);
    const [cls, docs] = await Promise.all([
      Tutorial.aggregate([{ $match: { teacher: { $in: ids } } }, { $group: { _id: '$teacher', n: { $sum: 1 } } }]),
      TeacherDocument.distinct('teacher', { teacher: { $in: ids }, kind: 'nrc' }),
    ]);
    const n = Object.fromEntries(cls.map((c) => [String(c._id), c.n]));
    const nrc = new Set(docs.map(String));
    extra = Object.fromEntries(teachers.map((u) => [String(u._id), { classCount: n[String(u._id)] || 0, nrcSent: nrc.has(String(u._id)) }]));
  }
  res.json({ total, users: users.map((u) => ({ ...u.toPublic(), ...extra[String(u._id)] })) });
});

// Anthony pressed WhatsApp on a teacher's row (1.31): remember when, so the list shows "messaged on <date>"
router.post('/teachers/:id/whatsapp', async (req, res) => {
  const teacher = await User.findOne({ _id: req.params.id, role: 'teacher' });
  if (!teacher) throw new HttpError(404, 'Teacher not found');
  teacher.whatsappMessagedAt = new Date();
  teacher.whatsappMessageStep = String(req.body?.step || '').slice(0, 40);
  await teacher.save();
  await logAdmin(req, 'teacher.whatsapp', { type: 'user', id: teacher._id, summary: `Opened WhatsApp to ${teacher.name} (${teacher.whatsappMessageStep})` });
  res.json({ whatsappMessagedAt: teacher.whatsappMessagedAt });
});

// Approve / reject / suspend a teacher
router.patch('/teachers/:id/status', async (req, res) => {
  const { status, note } = req.body;
  if (!['active', 'rejected', 'suspended'].includes(status)) throw new HttpError(400, 'Invalid status');
  const teacher = await User.findOne({ _id: req.params.id, role: 'teacher' });
  if (!teacher) throw new HttpError(404, 'Teacher not found');
  // Approving: since 1.26 the fee comes after approval. Teachers who already paid (old order) or whose fee is
  // waived go straight to active; everyone else is approved with the fee still to pay (awaiting_fee).
  // Since 1.28 approval means "NRC seen and call done": the class goes live. The fee is separate.
  const next = status;
  if (status === 'active' && !(teacher.teacherChecks?.nrc && teacher.teacherChecks?.call)) {
    throw new HttpError(409, 'Tick "NRC seen" and "Short call done" in Review documents first. Families only see a teacher after both.');
  }
  if (status === 'active' && req.body.waiveFee === true && !teacher.teacherFeeWaivedAt) teacher.teacherFeeWaivedAt = new Date();
  // Rejecting can refund the onboarding fee. Refund first: if Flutterwave refuses, nothing changes.
  let refunded = null;
  if (status === 'rejected' && req.body.refundFee === true) {
    const fee = await Payment.findOne({ user: teacher._id, purpose: 'teacher_onboarding', status: 'successful' }).sort({ createdAt: -1 });
    if (!fee) throw new HttpError(409, teacher.teacherFeeWaivedAt ? 'This teacher\'s fee was waived, so there is nothing to refund' : 'There is no paid onboarding fee to refund');
    refunded = await refundPayment(req, fee, `Teacher application not approved${note ? `: ${String(note).slice(0, 200)}` : ''}`, { keepTeacherStatus: true });
  }
  teacher.teacherStatus = next;
  teacher.teacherReviewNote = status === 'active' ? undefined : String(note || '').slice(0, 500);
  await teacher.save();
  // Verification documents are kept for a while after the decision, then deleted automatically
  if (status === 'active' || status === 'rejected') {
    await TeacherDocument.updateMany({ teacher: teacher._id }, { deleteAfter: new Date(Date.now() + KEEP_DAYS_AFTER_DECISION * 86400000) });
  }
  await logAdmin(req, `teacher.${status === 'active' ? 'approve' : status === 'rejected' ? 'reject' : 'suspend'}`, {
    type: 'user', id: teacher._id,
    summary: `${status === 'active' ? 'Approved' : status === 'rejected' ? 'Rejected' : 'Suspended'} teacher ${teacher.name}${status === 'active' && req.body.waiveFee ? ' and waived the fee' : ''}${note ? `: ${String(note).slice(0, 120)}` : ''}`,
  });

  // A teacher who is no longer active can't sell tutorials
  if (status !== 'active') await Tutorial.updateMany({ teacher: teacher._id }, { published: false });
  // Classes the teacher prepared while waiting go live now
  let wentLive = 0;
  if (status === 'active') wentLive = await publishWaiting(teacher);
  // Tell them. A failed email never undoes the decision; the admin can send it again.
  let emailed = false;
  if (req.body.notify !== false) {
    try {
      if (status === 'active') await sendTeacherApproved(teacher);
      else await sendTeacherDecision(teacher, status, teacher.teacherReviewNote, refunded);
      emailed = true;
    } catch (err) {
      console.error('Teacher decision email failed:', teacher.email, err.message);
    }
  }
  res.json({ user: teacher.toPublic(), emailed, wentLive, refunded: refunded ? { amount: refunded.amount, currency: refunded.currency } : null });
});

// Waive the onboarding fee without changing anything else (e.g. early or invited teachers)
router.post('/teachers/:id/waive-fee', async (req, res) => {
  const teacher = await User.findOne({ _id: req.params.id, role: 'teacher' });
  if (!teacher) throw new HttpError(404, 'Teacher not found');
  if (teacher.teacherFeePaidAt) throw new HttpError(409, 'They have already paid the fee');
  teacher.teacherFeeWaivedAt = new Date();
  await teacher.save();
  await logAdmin(req, 'teacher.waive_fee', { type: 'user', id: teacher._id, summary: `Waived ${teacher.name}'s onboarding fee` });
  res.json({ user: teacher.toPublic() });
});

// The admin's checklist for a teacher application (NRC seen, qualification or experience seen, call done)
router.patch('/teachers/:id/checks', async (req, res) => {
  const teacher = await User.findOne({ _id: req.params.id, role: 'teacher' });
  if (!teacher) throw new HttpError(404, 'Teacher not found');
  const c = teacher.teacherChecks || {};
  for (const k of ['nrc', 'qualification', 'call']) if (typeof req.body[k] === 'boolean') c[k] = req.body[k];
  if (typeof req.body.note === 'string') c.note = req.body.note.trim().slice(0, 1000);
  c.by = req.user._id;
  c.at = new Date();
  teacher.teacherChecks = c;
  await teacher.save();
  // Approved teacher whose NRC and call are now both ticked: classes waiting to go live are published.
  // Unticking either hides their classes again.
  let wentLive = 0;
  if (teacher.teacherStatus === 'active' && c.nrc && c.call) wentLive = await publishWaiting(teacher);
  else if (teacher.teacherStatus === 'active') await Tutorial.updateMany({ teacher: teacher._id, published: true }, { published: false, readyToPublish: true });
  const done = ['nrc', 'qualification', 'call'].filter((k) => c[k]);
  await logAdmin(req, 'teacher.checks', { type: 'user', id: teacher._id, summary: `Updated ${teacher.name}'s checks: ${done.length ? done.join(', ') : 'none'} done` });
  res.json({ user: teacher.toPublic(), wentLive });
});

// Edit, suspend or unsuspend an account (not your own)
router.patch('/users/:id', async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) throw new HttpError(400, "You can't change your own account here");
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  if (user.deletedAt) throw new HttpError(409, 'This account has been deleted');
  const changes = [];
  if (typeof req.body.disabled === 'boolean' && req.body.disabled !== Boolean(user.disabled)) {
    if (user.role === 'admin') throw new HttpError(400, "Admins can't be suspended here");
    user.disabled = req.body.disabled;
    user.disabledReason = req.body.disabled ? String(req.body.reason || '').trim().slice(0, 300) : undefined;
    changes.push(req.body.disabled ? `suspended${user.disabledReason ? ` (${user.disabledReason})` : ''}` : 'unsuspended');
    if (req.body.disabled && user.role === 'teacher') await Tutorial.updateMany({ teacher: user._id }, { published: false });
  }
  if (req.body.emailVerified === true && !user.emailVerifiedAt) { user.emailVerifiedAt = new Date(); changes.push('email marked confirmed'); }
  for (const k of ['name', 'phone', 'gradeLevel', 'guardianName', 'guardianPhone']) {
    if (typeof req.body[k] === 'string' && req.body[k].trim() !== (user[k] || '')) { user[k] = req.body[k].trim(); changes.push(`${k} changed`); }
  }
  if (typeof req.body.email === 'string') {
    const email = req.body.email.trim().toLowerCase();
    if (email && email !== user.email) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'That email address does not look right');
      if (await User.exists({ email, _id: { $ne: user._id } })) throw new HttpError(409, 'Another account already uses that email');
      user.email = email;
      user.emailVerifiedAt = undefined; // the new address needs confirming
      changes.push('email changed');
    }
  }
  if (!changes.length) return res.json({ user: user.toPublic() });
  await user.save();
  await logAdmin(req, 'user.update', { type: 'user', id: user._id, summary: `${user.name}: ${changes.join(', ')}` });
  res.json({ user: user.toPublic() });
});

// Everything about one account, for the admin's detail view
router.get('/users/:id', async (req, res) => {
  const user = await User.findById(req.params.id).populate('children', 'name email gradeLevel');
  if (!user) throw new HttpError(404, 'User not found');
  const [enrollments, payments, teaching, parents, attempts, attendance] = await Promise.all([
    Enrollment.find({ student: user._id }).populate({ path: 'tutorial', select: 'title subject teacher', populate: { path: 'teacher', select: 'name' } }).sort({ createdAt: -1 }).limit(50),
    Payment.find({ $or: [{ user: user._id }, { teacher: user._id }] }).populate('tutorial', 'title').populate('user', 'name').sort({ createdAt: -1 }).limit(50),
    user.role === 'teacher' ? Tutorial.find({ teacher: user._id }).select('title subject gradeLevel published enrolledCount capacity price currency billing').sort({ createdAt: -1 }) : [],
    user.role === 'student' ? User.find({ children: user._id }).select('name email phone') : [],
    Attempt.countDocuments({ student: user._id }),
    Attendance.countDocuments({ user: user._id }),
  ]);
  res.json({ user: user.toPublic(), enrollments, payments, teaching, parents, counts: { attempts, attendance } });
});

// Delete an account: personal details are removed and sign-in stops, but payment and class records stay
// (needed for accounting and refunds). This cannot be undone.
router.post('/users/:id/delete', async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) throw new HttpError(400, "You can't delete your own account");
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  if (user.role === 'admin') throw new HttpError(400, "Admin accounts can't be deleted here");
  if (user.deletedAt) throw new HttpError(409, 'This account is already deleted');
  if (String(req.body.confirmEmail || '').trim().toLowerCase() !== user.email) {
    throw new HttpError(400, "Type the account's email address exactly to confirm");
  }
  user.name = 'Deleted user';
  user.email = `deleted-${user._id}@deleted.invalid`;
  user.password = crypto.randomBytes(32).toString('base64url');
  user.disabled = true;
  user.deletedAt = new Date();
  for (const k of ['phone', 'guardianName', 'guardianPhone', 'bio', 'googleId', 'disabledReason', 'teacherReviewNote', 'parentLinkCode']) user[k] = undefined;
  user.subjects = [];
  user.children = [];
  if (user.payout) user.payout = { method: user.payout.method };
  await user.save();
  await Promise.all([
    AuthToken.deleteMany({ user: user._id }),
    User.updateMany({ children: user._id }, { $pull: { children: user._id } }),
    user.role === 'teacher' ? Tutorial.updateMany({ teacher: user._id }, { published: false }) : null,
    Review.updateMany({ student: user._id }, { hidden: true }),
  ]);
  // Free their seats in classes they were still attending
  const active = await Enrollment.find({ student: user._id, status: 'active' });
  for (const e of active) {
    e.status = 'cancelled';
    await e.save();
    await Tutorial.updateOne({ _id: e.tutorial, enrolledCount: { $gt: 0 } }, { $inc: { enrolledCount: -1 } });
  }
  await logAdmin(req, 'user.delete', { type: 'user', id: user._id, summary: `Deleted a ${user.role} account (ref ${String(user._id).slice(-6)})` }); // no name or email: they were deleted
  res.json({ ok: true });
});

// Send (or resend) the "you're approved" email to one teacher
router.post('/teachers/:id/approval-email', async (req, res) => {
  const teacher = await User.findOne({ _id: req.params.id, role: 'teacher', teacherStatus: 'active', deletedAt: null });
  if (!teacher) throw new HttpError(404, 'Only approved teachers can get this email');
  await sendTeacherApproved(teacher);
  await logAdmin(req, 'teacher.approval_email', { type: 'user', id: teacher._id, summary: `Sent the approval email to ${teacher.name}` });
  res.json({ ok: true });
});

// Send it to every approved teacher who never got one (approved before v1.22)
router.post('/teachers/approval-emails', async (req, res) => {
  const teachers = await User.find({ role: 'teacher', teacherStatus: 'active', teacherApprovalEmailAt: null, disabled: { $ne: true }, deletedAt: null }).limit(500);
  let sent = 0;
  let failed = 0;
  for (const t of teachers) {
    try { await sendTeacherApproved(t); sent++; } catch (err) { failed++; console.error('Approval email failed:', t.email, err.message); }
  }
  await logAdmin(req, 'teacher.approval_emails', { summary: `Sent the approval email to ${sent} approved teacher(s)${failed ? `, ${failed} failed` : ''}` });
  res.json({ sent, failed });
});

// Send the email-confirmation link again
router.post('/users/:id/resend-confirmation', async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  if (user.emailVerifiedAt) throw new HttpError(409, 'This email is already confirmed');
  await sendEmailCheck(user);
  await logAdmin(req, 'user.resend_confirmation', { type: 'user', id: user._id, summary: `Sent the email confirmation again to ${user.email}` });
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
  await logAdmin(_req, 'teacher.resend_all', { summary: `Sent the email confirmation again to ${sent} teacher(s)${failed ? `, ${failed} failed` : ''}` });
  res.json({ sent, failed });
});

// A one-time reset link to pass on to someone who can't get the email or SMS (valid 24 hours)
router.post('/users/:id/reset-link', async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  const token = await issueLinkToken(user._id, 'reset', 24 * 60);
  await logAdmin(req, 'user.reset_link', { type: 'user', id: user._id, summary: `Made a password reset link for ${user.name}` });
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
  await logAdmin(req, t.published ? 'tuition.show' : 'tuition.hide', { type: 'tuition', id: t._id, summary: `${t.published ? 'Showed' : 'Hid'} the tuition "${t.title}"` });
  res.json({ tutorial: t });
});

// Delete a tuition nobody has paid for or joined. Otherwise hide it, so records stay intact.
router.delete('/tutorials/:id', async (req, res) => {
  const t = await Tutorial.findById(req.params.id);
  if (!t) throw new HttpError(404, 'Tuition not found');
  const [paid, joined] = await Promise.all([
    Payment.exists({ tutorial: t._id, status: { $in: ['successful', 'refunded'] } }),
    Enrollment.exists({ tutorial: t._id, status: { $in: ['active', 'expired'] } }),
  ]);
  if (paid || joined) throw new HttpError(409, 'Students have joined or paid for this tuition, so it can only be hidden, not deleted');
  await Enrollment.deleteMany({ tutorial: t._id });
  await Payment.deleteMany({ tutorial: t._id, status: { $in: ['pending', 'failed'] } });
  await t.deleteOne();
  await logAdmin(req, 'tuition.delete', { type: 'tuition', id: t._id, summary: `Deleted the tuition "${t.title}"` });
  res.json({ ok: true });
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

/**
 * Full refund through Flutterwave. Cancels the enrollment it paid for; an onboarding refund puts the teacher
 * back to "not paid" unless keepTeacherStatus is set (used when rejecting a teacher).
 */
export async function refundPayment(req, payment, reason, { keepTeacherStatus = false } = {}) {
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
  await logAdmin(req, 'payment.refund', { type: 'payment', id: locked._id, summary: `Refunded ${locked.currency} ${locked.amount}: ${reason}` });

  if (locked.purpose === 'enrollment' && locked.enrollment) {
    const enr = await Enrollment.findOneAndUpdate(
      { _id: locked.enrollment, status: 'active' },
      { status: 'cancelled' },
      { returnDocument: 'after' }
    );
    if (enr) await Tutorial.updateOne({ _id: enr.tutorial, enrolledCount: { $gt: 0 } }, { $inc: { enrolledCount: -1 } });
  } else if (locked.purpose === 'teacher_onboarding' && !keepTeacherStatus) {
    // Refunded: the fee counts as unpaid again (due again if they already have paying students)
    await User.updateOne({ _id: locked.user }, { $unset: { teacherFeePaidAt: 1 } });
    await Tutorial.updateMany({ teacher: locked.user }, { published: false });
  }
  return locked;
}

// Full refund through Flutterwave; cancels the enrollment it paid for
router.post('/payments/:id/refund', async (req, res) => {
  const reason = String(req.body.reason || '').trim();
  if (!reason) throw new HttpError(400, 'Give a reason for the refund');
  const payment = await Payment.findOne({ _id: req.params.id, status: 'successful' });
  if (!payment) throw new HttpError(404, 'Only successful payments can be refunded');
  res.json({ payment: await refundPayment(req, payment, reason) });
});

// Things waiting for an admin, for the Overview's "Needs you" list
router.get('/needs-you', async (_req, res) => {
  res.json(await needsYou());
});

// Operator access (the daily follow-up assistant): on/off switch, off by default
router.get('/operator', async (_req, res) => {
  res.json({ keySet: operatorKeySet(), enabled: (await getSetting('operator.enabled', false)) === true, lastUsedAt: await getSetting('operator.lastUsedAt') });
});
router.put('/operator', async (req, res) => {
  const enabled = req.body.enabled === true;
  if (enabled && !operatorKeySet()) throw new HttpError(409, 'Add OPERATOR_KEY (32 or more characters) on Render first');
  await setSetting('operator.enabled', enabled, req.user._id);
  await logAdmin(req, enabled ? 'operator.on' : 'operator.off', { summary: `Turned operator access ${enabled ? 'on' : 'off'}` });
  res.json({ keySet: operatorKeySet(), enabled, lastUsedAt: await getSetting('operator.lastUsedAt') });
});

// Charts and trends for the Overview tab
router.get('/analytics', async (req, res) => {
  const days = Math.min(365, Math.max(7, Number(req.query.days) || 30));
  const since = new Date(Date.now() - days * 86400000);
  const tz = config.timezone;
  const day = (field) => ({ $dateToString: { format: '%Y-%m-%d', date: field, timezone: tz } });
  const [signups, revenue, teacherStatus, topTuitions, subjects, attempts, attendance, newEnrollments, unconfirmed] = await Promise.all([
    User.aggregate([
      { $match: { createdAt: { $gte: since }, role: { $ne: 'admin' } } },
      { $group: { _id: { d: day('$createdAt'), r: '$role' }, n: { $sum: 1 } } },
    ]),
    Payment.aggregate([
      { $match: { status: 'successful', createdAt: { $gte: since } } },
      { $group: { _id: day({ $ifNull: ['$paidAt', '$createdAt'] }), gross: { $sum: '$amount' }, platform: { $sum: { $ifNull: ['$platformAmount', '$amount'] } }, n: { $sum: 1 } } },
    ]),
    User.aggregate([{ $match: { role: 'teacher', deletedAt: null } }, { $group: { _id: '$teacherStatus', n: { $sum: 1 } } }]),
    Tutorial.find({ published: true }).sort({ enrolledCount: -1 }).limit(5).select('title subject enrolledCount capacity').populate('teacher', 'name'),
    Tutorial.aggregate([{ $match: { published: true } }, { $group: { _id: '$subject', tuitions: { $sum: 1 }, students: { $sum: '$enrolledCount' } } }, { $sort: { students: -1, tuitions: -1 } }, { $limit: 8 }]),
    Attempt.countDocuments({ createdAt: { $gte: since } }),
    Attendance.countDocuments({ createdAt: { $gte: since } }),
    Enrollment.countDocuments({ createdAt: { $gte: since }, status: { $in: ['active', 'expired', 'cancelled'] } }),
    User.countDocuments({ verificationRequired: true, emailVerifiedAt: null, deletedAt: null }),
  ]);
  // One row per day, oldest first, with zeros for quiet days
  const series = [];
  const fmtDay = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  for (let i = days - 1; i >= 0; i--) {
    const d = fmtDay.format(new Date(Date.now() - i * 86400000));
    series.push({ date: d, student: 0, parent: 0, teacher: 0, signups: 0, revenue: 0, earnings: 0, payments: 0 });
  }
  const byDate = Object.fromEntries(series.map((r) => [r.date, r]));
  for (const s of signups) { const r = byDate[s._id.d]; if (r) { r[s._id.r] = s.n; r.signups += s.n; } }
  for (const p of revenue) { const r = byDate[p._id]; if (r) { r.revenue = p.gross; r.earnings = p.platform; r.payments = p.n; } }
  res.json({
    days,
    currency: config.currency,
    series,
    totals: {
      signups: series.reduce((n, r) => n + r.signups, 0),
      revenue: series.reduce((n, r) => n + r.revenue, 0),
      earnings: series.reduce((n, r) => n + r.earnings, 0),
      newEnrollments, attempts, attendance, unconfirmed,
    },
    teacherStatus: Object.fromEntries(teacherStatus.map((t) => [t._id || 'unknown', t.n])),
    topTuitions,
    subjects: subjects.map((s) => ({ subject: s._id || 'Other', tuitions: s.tuitions, students: s.students })),
  });
});

router.get('/log', async (req, res) => {
  const { limit, skip } = page(req);
  const [entries, total] = await Promise.all([
    AdminLog.find().populate('admin', 'name').sort({ createdAt: -1 }).skip(skip).limit(limit),
    AdminLog.countDocuments(),
  ]);
  res.json({ total, entries });
});

// CSV downloads for spreadsheets
const csvCell = (v) => {
  let s = v == null ? '' : v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@]/.test(s)) s = `'${s}`; // stop spreadsheet formulas
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const sendCsv = (res, name, header, rows) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  res.send([header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n'));
};
router.get('/export/users.csv', async (_req, res) => {
  const users = await User.find({ deletedAt: null }).sort({ createdAt: -1 }).limit(20000);
  sendCsv(res, 'onlinetuitionzm-users.csv',
    ['Name', 'Email', 'Phone', 'Role', 'Grade', 'Teacher status', 'Email confirmed', 'Suspended', 'Joined'],
    users.map((u) => [u.name, u.email, u.phone, u.role, u.gradeLevel, u.teacherStatus, u.emailVerifiedAt ? 'yes' : 'no', u.disabled ? 'yes' : 'no', u.createdAt]));
});
router.get('/export/payments.csv', async (_req, res) => {
  const payments = await Payment.find().populate('user', 'name email').populate('tutorial', 'title').populate('teacher', 'name').sort({ createdAt: -1 }).limit(50000);
  sendCsv(res, 'onlinetuitionzm-payments.csv',
    ['Date', 'Payer', 'Payer email', 'Purpose', 'Tuition', 'Teacher', 'Amount', 'Currency', 'Teacher share', 'Platform share', 'Status', 'Reference'],
    payments.map((p) => [p.paidAt || p.createdAt, p.user?.name, p.user?.email, p.purpose, p.tutorial?.title, p.teacher?.name, p.amount, p.currency, p.teacherAmount, p.platformAmount, p.status, p.txRef]));
});

export default router;
