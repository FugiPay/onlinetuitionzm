import { Router } from 'express';
import mongoose from 'mongoose';
import Review from '../models/Review.js';
import Tutorial from '../models/Tutorial.js';
import User from '../models/User.js';
import Enrollment from '../models/Enrollment.js';
import Attendance from '../models/Attendance.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import { HttpError } from '../utils.js';

const router = Router();

async function refreshRatings(tutorialId, teacherId) {
  const agg = async (match) => {
    const [r] = await Review.aggregate([{ $match: { ...match, hidden: false } }, { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } }]);
    return { ratingAvg: r ? Math.round(r.avg * 10) / 10 : 0, ratingCount: r?.n ?? 0 };
  };
  await Tutorial.updateOne({ _id: tutorialId }, await agg({ tutorial: new mongoose.Types.ObjectId(String(tutorialId)) }));
  await User.updateOne({ _id: teacherId }, await agg({ teacher: new mongoose.Types.ObjectId(String(teacherId)) }));
}

/** Students can review a tutorial they are enrolled in and have attended at least once. */
async function canReview(studentId, tutorialId) {
  const enrolled = await Enrollment.exists({ student: studentId, tutorial: tutorialId, status: { $in: ['active', 'cancelled'] }, activatedAt: { $exists: true } });
  if (!enrolled) return { ok: false, reason: 'Only students who joined this tutorial can review it' };
  const attended = await Attendance.exists({ user: studentId, tutorial: tutorialId, role: 'student' });
  if (!attended) return { ok: false, reason: 'You can review after attending your first class' };
  return { ok: true };
}

const shape = (r) => ({
  _id: r._id, rating: r.rating, comment: r.comment, reply: r.reply?.text ? r.reply : undefined, createdAt: r.createdAt,
  student: r.student?.name ? `${r.student.name.split(' ')[0]}${r.student.gradeLevel ? `, ${r.student.gradeLevel}` : ''}` : 'Student',
  tutorial: r.tutorial?.title ? { _id: r.tutorial._id, title: r.tutorial.title } : undefined,
});

// Public: reviews of a tutorial (+ whether the viewer may write one)
router.get('/tutorial/:id', optionalAuth, async (req, res) => {
  const reviews = await Review.find({ tutorial: req.params.id, hidden: false }).populate('student', 'name gradeLevel').sort({ createdAt: -1 }).limit(100);
  const out = { reviews: reviews.map(shape) };
  if (req.user?.role === 'student') {
    out.eligibility = await canReview(req.user._id, req.params.id);
    const mine = await Review.findOne({ tutorial: req.params.id, student: req.user._id });
    if (mine) out.mine = { rating: mine.rating, comment: mine.comment };
  }
  res.json(out);
});

router.get('/teacher/:id', async (req, res) => {
  const reviews = await Review.find({ teacher: req.params.id, hidden: false }).populate('student', 'name gradeLevel').populate('tutorial', 'title').sort({ createdAt: -1 }).limit(100);
  res.json({ reviews: reviews.map(shape) });
});

// Student writes or updates their review
router.post('/tutorial/:id', requireAuth, requireRole('student'), async (req, res) => {
  const tutorial = await Tutorial.findById(req.params.id);
  if (!tutorial) throw new HttpError(404, 'Tutorial not found');
  const elig = await canReview(req.user._id, tutorial._id);
  if (!elig.ok) throw new HttpError(403, elig.reason);
  const rating = Math.round(Number(req.body.rating));
  if (!(rating >= 1 && rating <= 5)) throw new HttpError(400, 'Choose 1 to 5 stars');
  const review = await Review.findOneAndUpdate(
    { tutorial: tutorial._id, student: req.user._id },
    { $set: { rating, comment: String(req.body.comment || '').slice(0, 1500), teacher: tutorial.teacher } },
    { upsert: true, returnDocument: 'after', runValidators: true }
  );
  await refreshRatings(tutorial._id, tutorial.teacher);
  res.status(201).json({ review: { rating: review.rating, comment: review.comment } });
});

// Teacher: reviews of my tutorials, and replies
router.get('/mine', requireAuth, requireRole('teacher'), async (req, res) => {
  const reviews = await Review.find({ teacher: req.user._id, hidden: false }).populate('student', 'name gradeLevel').populate('tutorial', 'title').sort({ createdAt: -1 });
  res.json({ ratingAvg: req.user.ratingAvg ?? 0, ratingCount: req.user.ratingCount ?? 0, reviews: reviews.map(shape) });
});

router.post('/:id/reply', requireAuth, requireRole('teacher'), async (req, res) => {
  const review = await Review.findOne({ _id: req.params.id, teacher: req.user._id });
  if (!review) throw new HttpError(404, 'Review not found');
  review.reply = { text: String(req.body.text || '').slice(0, 1500), at: new Date() };
  await review.save();
  res.json({ ok: true });
});

// Admin moderation
router.get('/', requireAuth, requireRole('admin'), async (_req, res) => {
  const reviews = await Review.find().populate('student', 'name email').populate('tutorial', 'title').populate('teacher', 'name').sort({ createdAt: -1 }).limit(200);
  res.json({
    reviews: reviews.map((r) => ({
      _id: r._id, rating: r.rating, comment: r.comment, hidden: r.hidden, createdAt: r.createdAt,
      student: r.student?.name, studentEmail: r.student?.email, tutorial: r.tutorial?.title, teacher: r.teacher?.name,
    })),
  });
});

router.patch('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const review = await Review.findById(req.params.id);
  if (!review) throw new HttpError(404, 'Review not found');
  review.hidden = Boolean(req.body.hidden);
  await review.save();
  await refreshRatings(review.tutorial, review.teacher);
  res.json({ ok: true });
});

export default router;
