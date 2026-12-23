import { Router } from 'express';
import Enrollment from '../models/Enrollment.js';
import Tutorial from '../models/Tutorial.js';
import Payment from '../models/Payment.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

async function myTutorials(user) {
  if (user.role === 'teacher') return Tutorial.find({ teacher: user._id }).populate('teacher', 'name');
  const students = user.role === 'parent' ? user.children : [user._id];
  const enrs = await Enrollment.find({ student: { $in: students }, status: 'active' }).populate({
    path: 'tutorial',
    populate: { path: 'teacher', select: 'name' },
  });
  const seen = new Set();
  return enrs.map((e) => e.tutorial).filter((t) => t && !seen.has(String(t._id)) && seen.add(String(t._id)));
}

// Enrollments for students (any status)
router.get('/enrollments', async (req, res) => {
  const list = await Enrollment.find({ student: req.user._id })
    .populate({ path: 'tutorial', populate: { path: 'teacher', select: 'name' } })
    .sort({ createdAt: -1 });
  res.json({ enrollments: list.filter((e) => e.tutorial) });
});

// Weekly timetable built from the schedule of every tutorial I teach or attend
router.get('/timetable', async (req, res) => {
  const tutorials = await myTutorials(req.user);
  const sessions = [];
  for (const t of tutorials) {
    for (const s of t.schedule) {
      sessions.push({
        tutorialId: t._id,
        title: t.title,
        subject: t.subject,
        teacher: t.teacher?.name,
        meetingLink: t.meetingLink,
        day: s.day,
        startTime: s.startTime,
        durationMins: s.durationMins,
      });
    }
  }
  sessions.sort((a, b) => a.day - b.day || a.startTime.localeCompare(b.startTime));
  res.json({ sessions });
});

// Study videos from tutorials I have access to
router.get('/videos', async (req, res) => {
  const tutorials = await myTutorials(req.user);
  res.json({
    groups: tutorials
      .filter((t) => t.videos.length)
      .map((t) => ({ tutorialId: t._id, title: t.title, subject: t.subject, videos: t.videos })),
  });
});

router.get('/payments', async (req, res) => {
  const list = await Payment.find({ user: req.user._id }).populate('tutorial', 'title').sort({ createdAt: -1 });
  res.json({ payments: list });
});

export default router;
