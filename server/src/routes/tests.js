import { Router } from 'express';
import Test from '../models/Test.js';
import Attempt from '../models/Attempt.js';
import Tutorial from '../models/Tutorial.js';
import Enrollment from '../models/Enrollment.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { HttpError, pick } from '../utils.js';

const router = Router();
router.use(requireAuth);

const EDITABLE = ['title', 'kind', 'instructions', 'timeLimitMins', 'opensAt', 'closesAt', 'showAnswersAfterSubmit', 'published', 'questions'];
const GRACE_MS = 60_000;

async function myTeachingTest(req) {
  const test = await Test.findOne({ _id: req.params.id, teacher: req.user._id });
  if (!test) throw new HttpError(404, 'Test not found');
  return test;
}

async function assertEnrolled(studentId, tutorialId) {
  if (!(await Enrollment.exists({ student: studentId, tutorial: tutorialId, status: 'active' }))) {
    throw new HttpError(403, 'Enroll in this tutorial to take its tests');
  }
}

function isOpen(test, now = new Date()) {
  return test.published && (!test.opensAt || test.opensAt <= now) && (!test.closesAt || test.closesAt > now);
}

/** Questions without the answers, for students taking the test */
const forStudent = (test) => ({
  _id: test._id, title: test.title, kind: test.kind, instructions: test.instructions, timeLimitMins: test.timeLimitMins,
  opensAt: test.opensAt, closesAt: test.closesAt, maxScore: test.maxScore,
  questions: test.questions.map((q) => ({ _id: q._id, type: q.type, text: q.text, options: q.options, points: q.points })),
});

function grade(test, answers) {
  let score = 0;
  let needsMarking = false;
  const marked = test.questions.map((q, i) => {
    const a = answers[i] || {};
    if (q.type === 'mcq') {
      const points = Number(a.choice) === q.correctIndex ? q.points : 0;
      score += points;
      return { choice: a.choice ?? null, points };
    }
    const text = String(a.text ?? '').slice(0, 5000);
    if (q.type === 'short') {
      const norm = (s) => s.trim().toLowerCase().replace(/\s+/g, ' ');
      const points = q.acceptedAnswers.some((x) => norm(x) === norm(text)) ? q.points : 0;
      score += points;
      return { text, points };
    }
    needsMarking = needsMarking || text.trim().length > 0;
    return { text, points: text.trim() ? null : 0 };
  });
  return { answers: marked, score, needsMarking };
}

// ---------- Teachers ----------
router.post('/', requireRole('teacher'), async (req, res) => {
  const tutorial = await Tutorial.findOne({ _id: req.body.tutorial, teacher: req.user._id });
  if (!tutorial) throw new HttpError(404, 'Tutorial not found');
  const test = await Test.create({ ...pick(req.body, EDITABLE), tutorial: tutorial._id, teacher: req.user._id });
  res.status(201).json({ test });
});

router.patch('/:id', requireRole('teacher'), async (req, res) => {
  const test = await myTeachingTest(req);
  const started = await Attempt.exists({ test: test._id });
  const changes = pick(req.body, EDITABLE);
  if (started && changes.questions) throw new HttpError(409, "Students have already started this test, so its questions can't change");
  Object.assign(test, changes);
  await test.save();
  res.json({ test });
});

router.delete('/:id', requireRole('teacher'), async (req, res) => {
  const test = await myTeachingTest(req);
  if (await Attempt.exists({ test: test._id })) throw new HttpError(409, 'Students have taken this test. Unpublish it instead.');
  await test.deleteOne();
  res.json({ ok: true });
});

router.get('/:id/results', requireRole('teacher'), async (req, res) => {
  const test = await myTeachingTest(req);
  const attempts = await Attempt.find({ test: test._id }).populate('student', 'name gradeLevel').sort({ submittedAt: -1 });
  res.json({ test: { ...test.toObject({ virtuals: true }) }, attempts });
});

// Teacher marks long answers (and may override any mark)
router.patch('/attempts/:attemptId', requireRole('teacher'), async (req, res) => {
  const attempt = await Attempt.findById(req.params.attemptId);
  if (!attempt) throw new HttpError(404, 'Attempt not found');
  const test = await Test.findOne({ _id: attempt.test, teacher: req.user._id });
  if (!test) throw new HttpError(404, 'Attempt not found');
  for (const [i, m] of Object.entries(req.body.marks || {})) {
    const q = test.questions[Number(i)];
    if (!q || !attempt.answers[Number(i)]) continue;
    const pts = Math.max(0, Math.min(q.points, Number(m.points)));
    attempt.answers[Number(i)].points = Number.isFinite(pts) ? pts : null;
    if (m.feedback !== undefined) attempt.answers[Number(i)].feedback = String(m.feedback).slice(0, 1000);
  }
  attempt.score = attempt.answers.reduce((n, a) => n + (a.points ?? 0), 0);
  attempt.needsMarking = attempt.answers.some((a) => a.points == null);
  attempt.markModified('answers');
  await attempt.save();
  res.json({ attempt });
});

// ---------- Hub: everything test-related for the signed-in user ----------
router.get('/hub', async (req, res) => {
  if (req.user.role === 'teacher') {
    const tests = await Test.find({ teacher: req.user._id }).populate('tutorial', 'title subject').sort({ createdAt: -1 });
    const counts = await Attempt.aggregate([
      { $match: { test: { $in: tests.map((t) => t._id) }, submittedAt: { $exists: true } } },
      { $group: { _id: '$test', submitted: { $sum: 1 }, toMark: { $sum: { $cond: ['$needsMarking', 1, 0] } }, avg: { $avg: '$score' } } },
    ]);
    const byTest = Object.fromEntries(counts.map((c) => [String(c._id), c]));
    return res.json({
      role: 'teacher',
      tests: tests.map((t) => ({
        _id: t._id, title: t.title, kind: t.kind, published: t.published, tutorial: t.tutorial, maxScore: t.maxScore,
        opensAt: t.opensAt, closesAt: t.closesAt,
        submitted: byTest[String(t._id)]?.submitted ?? 0, toMark: byTest[String(t._id)]?.toMark ?? 0, average: byTest[String(t._id)]?.avg ?? null,
      })),
    });
  }
  const studentIds = req.user.role === 'parent' ? req.user.children : [req.user._id];
  const enrollments = await Enrollment.find({ student: { $in: studentIds }, status: 'active' }).select('tutorial student');
  const tests = await Test.find({ tutorial: { $in: enrollments.map((e) => e.tutorial) }, published: true })
    .populate('tutorial', 'title subject')
    .sort({ closesAt: 1, createdAt: -1 });
  const attempts = await Attempt.find({ student: { $in: studentIds }, test: { $in: tests.map((t) => t._id) } }).populate('student', 'name');
  const now = new Date();
  const rows = [];
  for (const e of enrollments) {
    for (const t of tests.filter((x) => String(x.tutorial._id) === String(e.tutorial))) {
      const a = attempts.find((x) => String(x.test) === String(t._id) && String(x.student._id) === String(e.student));
      let status = 'upcoming';
      if (a?.submittedAt) status = a.needsMarking ? 'awaiting_marks' : 'done';
      else if (a) status = 'in_progress';
      else if (isOpen(t, now)) status = 'open';
      else if (t.closesAt && t.closesAt <= now) status = 'missed';
      rows.push({
        _id: t._id, title: t.title, kind: t.kind, tutorial: t.tutorial, maxScore: t.maxScore, timeLimitMins: t.timeLimitMins,
        opensAt: t.opensAt, closesAt: t.closesAt, status, score: a?.submittedAt ? a.score : null,
        student: req.user.role === 'parent' ? a?.student?.name ?? null : undefined, studentId: String(e.student),
      });
    }
  }
  res.json({ role: req.user.role, tests: rows });
});

// ---------- Students ----------
router.get('/:id', async (req, res) => {
  const test = await Test.findById(req.params.id).populate('tutorial', 'title teacher');
  if (!test) throw new HttpError(404, 'Test not found');
  if (String(test.teacher) === String(req.user._id)) return res.json({ test: test.toObject({ virtuals: true }), role: 'teacher' });
  if (req.user.role !== 'student') throw new HttpError(403, 'Only enrolled students can open tests');
  await assertEnrolled(req.user._id, test.tutorial._id);
  if (!test.published) throw new HttpError(404, 'Test not found');
  const attempt = await Attempt.findOne({ test: test._id, student: req.user._id });
  const out = { test: { ...forStudent(test), tutorial: { _id: test.tutorial._id, title: test.tutorial.title } }, open: isOpen(test), role: 'student' };
  if (attempt) {
    out.attempt = attempt;
    if (attempt.submittedAt && test.showAnswersAfterSubmit) {
      out.solutions = test.questions.map((q) => ({ correctIndex: q.correctIndex, acceptedAnswers: q.acceptedAnswers }));
    }
  }
  res.json(out);
});

router.post('/:id/start', requireRole('student'), async (req, res) => {
  const test = await Test.findById(req.params.id);
  if (!test || !test.published) throw new HttpError(404, 'Test not found');
  await assertEnrolled(req.user._id, test.tutorial);
  const existing = await Attempt.findOne({ test: test._id, student: req.user._id });
  if (existing) return res.json({ attempt: existing });
  if (!isOpen(test)) throw new HttpError(409, 'This test is not open');
  const attempt = await Attempt.create({ test: test._id, tutorial: test.tutorial, student: req.user._id, maxScore: test.maxScore });
  res.status(201).json({ attempt });
});

router.post('/:id/submit', requireRole('student'), async (req, res) => {
  const test = await Test.findById(req.params.id);
  if (!test) throw new HttpError(404, 'Test not found');
  const attempt = await Attempt.findOne({ test: test._id, student: req.user._id });
  if (!attempt) throw new HttpError(409, 'Start the test first');
  if (attempt.submittedAt) throw new HttpError(409, 'Already submitted');
  const now = new Date();
  const deadline = Math.min(
    test.timeLimitMins ? attempt.startedAt.getTime() + test.timeLimitMins * 60_000 : Infinity,
    test.closesAt ? test.closesAt.getTime() : Infinity
  );
  const { answers, score, needsMarking } = grade(test, Array.isArray(req.body.answers) ? req.body.answers : []);
  Object.assign(attempt, { answers, score, needsMarking, maxScore: test.maxScore, submittedAt: now, late: now.getTime() > deadline + GRACE_MS });
  await attempt.save();
  res.json({ attempt });
});

export default router;
