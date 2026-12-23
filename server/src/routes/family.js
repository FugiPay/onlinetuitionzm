import { Router } from 'express';
import crypto from 'node:crypto';
import User from '../models/User.js';
import Enrollment from '../models/Enrollment.js';
import Attendance from '../models/Attendance.js';
import Payment from '../models/Payment.js';
import Attempt from '../models/Attempt.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { HttpError } from '../utils.js';

const router = Router();
router.use(requireAuth);

const newCode = () => crypto.randomBytes(4).toString('base64url').replace(/[-_]/g, 'X').slice(0, 6).toUpperCase();

// Student: get (or create) the code a parent uses to link to them
router.get('/link-code', requireRole('student'), async (req, res) => {
  const me = await User.findById(req.user._id).select('+parentLinkCode');
  if (!me.parentLinkCode) {
    for (let i = 0; i < 5 && !me.parentLinkCode; i++) {
      try {
        me.parentLinkCode = newCode();
        await me.save();
      } catch (err) {
        if (err.code !== 11000) throw err;
        me.parentLinkCode = undefined;
      }
    }
  }
  const parents = await User.find({ role: 'parent', children: me._id }).select('name');
  res.json({ code: me.parentLinkCode, parents: parents.map((p) => p.name) });
});

// Parent: link a child with their code
router.post('/children', requireRole('parent'), async (req, res) => {
  const code = String(req.body.code || '').trim().toUpperCase();
  const child = await User.findOne({ role: 'student', parentLinkCode: code });
  if (!child) throw new HttpError(404, 'No student found with that code. Ask your child to check My space → Settings.');
  await User.updateOne({ _id: req.user._id }, { $addToSet: { children: child._id } });
  res.status(201).json({ child: { _id: child._id, name: child.name, gradeLevel: child.gradeLevel } });
});

router.delete('/children/:id', requireRole('parent'), async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $pull: { children: req.params.id } });
  res.json({ ok: true });
});

function assertMyChild(req) {
  if (!req.user.children.some((c) => String(c) === String(req.params.id))) throw new HttpError(404, 'Child not found');
}

// Parent: everything about each child at a glance
router.get('/children', requireRole('parent'), async (req, res) => {
  const children = await User.find({ _id: { $in: req.user.children }, role: 'student' }).select('name gradeLevel');
  res.json({ children });
});

router.get('/children/:id', requireRole('parent'), async (req, res) => {
  assertMyChild(req);
  const child = await User.findById(req.params.id).select('name gradeLevel');
  const enrollments = await Enrollment.find({ student: child._id, status: 'active' }).populate({
    path: 'tutorial',
    select: 'title subject schedule teacher',
    populate: { path: 'teacher', select: 'name' },
  });
  const attendance = await Attendance.find({ user: child._id, role: 'student' }).sort({ sessionDate: -1 }).limit(200);
  const payments = await Payment.find({
    purpose: 'enrollment',
    enrollment: { $in: (await Enrollment.find({ student: child._id }).select('_id')).map((e) => e._id) },
  })
    .populate('tutorial', 'title')
    .populate('user', 'name')
    .sort({ createdAt: -1 });

  const classes = enrollments
    .filter((e) => e.tutorial)
    .map(({ tutorial: t }) => {
      const mine = attendance.filter((a) => String(a.tutorial) === String(t._id));
      return {
        _id: t._id,
        title: t.title,
        subject: t.subject,
        teacher: t.teacher?.name,
        schedule: t.schedule,
        sessionsAttended: mine.length,
        minutesInClass: Math.round(mine.reduce((n, a) => n + a.minutes, 0)),
        lastAttended: mine[0]?.sessionDate,
      };
    });
  const attempts = await Attempt.find({ student: child._id, submittedAt: { $exists: true } })
    .populate('test', 'title kind')
    .populate('tutorial', 'title')
    .sort({ submittedAt: -1 })
    .limit(50);
  res.json({
    child,
    classes,
    marks: attempts.map((a) => ({
      _id: a._id, test: a.test?.title, kind: a.test?.kind, tutorial: a.tutorial?.title, submittedAt: a.submittedAt,
      score: a.score, maxScore: a.maxScore, awaitingMarks: a.needsMarking,
    })),
    payments: payments.map((p) => ({
      _id: p._id, createdAt: p.createdAt, tutorial: p.tutorial?.title, amount: p.amount, currency: p.currency, status: p.status, paidBy: p.user?.name,
    })),
  });
});

export default router;
