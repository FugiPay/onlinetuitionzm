import { Router } from 'express';
import Tutorial from '../models/Tutorial.js';
import Enrollment from '../models/Enrollment.js';
import Attendance from '../models/Attendance.js';
import { requireAuth } from '../middleware/auth.js';
import { createToken, ensureRoom, listRecordings, liveVideoEnabled, recordingLink, roomNameFor } from '../services/daily.js';
import { currentSlot, nextSlot, nowInSchoolTz } from '../services/schedule.js';
import { HttpError } from '../utils.js';

const router = Router();
router.use(requireAuth);

/** Loads the tutorial and works out whether the user is its teacher or an enrolled student. */
async function access(req) {
  const t = await Tutorial.findById(req.params.id);
  if (!t) throw new HttpError(404, 'Tutorial not found');
  if (String(t.teacher) === String(req.user._id)) return { t, role: 'teacher' };
  if (req.user.role === 'admin') return { t, role: 'admin' };
  const enr = await Enrollment.exists({ tutorial: t._id, student: req.user._id, status: 'active' });
  if (!enr) throw new HttpError(403, 'Enroll in this tutorial to join its classes');
  return { t, role: 'student' };
}

// Status for the live class page
router.get('/:id', async (req, res) => {
  const { t, role } = await access(req);
  res.json({
    title: t.title,
    role,
    inPlatform: liveVideoEnabled(),
    externalLink: liveVideoEnabled() ? null : t.meetingLink || null,
    live: currentSlot(t),
    next: nextSlot(t),
  });
});

// Get a personal token to enter the room. Students only during a session window.
router.post('/:id/join', async (req, res) => {
  const { t, role } = await access(req);
  const slot = currentSlot(t);
  if (role === 'student' && !slot) throw new HttpError(409, 'This class is not live right now. Check the timetable for the next session.');

  if (role !== 'admin') {
    const sessionDate = slot?.sessionDate ?? nowInSchoolTz().date;
    const sessionStart = slot?.startTime ?? 'extra';
    const now = new Date();
    await Attendance.updateOne(
      { tutorial: t._id, user: req.user._id, sessionDate, sessionStart },
      { $setOnInsert: { role, firstJoinedAt: now }, $set: { lastSeenAt: now } },
      { upsert: true }
    );
  }

  if (!liveVideoEnabled()) {
    if (!t.meetingLink) throw new HttpError(409, 'The teacher has not added a class link yet');
    return res.json({ externalLink: t.meetingLink });
  }
  const room = await ensureRoom(t);
  const token = await createToken({ roomName: room.name, user: req.user, isTeacher: role === 'teacher' });
  res.json({ roomUrl: room.url, token });
});

// Called every minute by the class page while the person is in the room
router.post('/:id/heartbeat', async (req, res) => {
  const { t } = await access(req);
  const slot = currentSlot(t);
  const sessionDate = slot?.sessionDate ?? nowInSchoolTz().date;
  const sessionStart = slot?.startTime ?? 'extra';
  const row = await Attendance.findOne({ tutorial: t._id, user: req.user._id, sessionDate, sessionStart });
  if (row) {
    const now = new Date();
    // Count at most 2 minutes per beat so a sleeping laptop doesn't inflate attendance
    const gap = Math.min(2, (now - row.lastSeenAt) / 60000);
    row.minutes = Math.round((row.minutes + gap) * 10) / 10;
    row.lastSeenAt = now;
    await row.save();
  }
  res.json({ ok: true });
});

// Attendance register for the teacher (or admin)
router.get('/:id/attendance', async (req, res) => {
  const { t, role } = await access(req);
  if (role === 'student') {
    const mine = await Attendance.find({ tutorial: t._id, user: req.user._id }).sort({ sessionDate: -1 }).limit(100);
    return res.json({ sessions: mine.map((a) => ({ sessionDate: a.sessionDate, sessionStart: a.sessionStart, minutes: a.minutes })) });
  }
  const rows = await Attendance.find({ tutorial: t._id, role: 'student' }).populate('user', 'name gradeLevel').sort({ sessionDate: -1 }).limit(2000);
  const enrolled = await Enrollment.countDocuments({ tutorial: t._id, status: 'active' });
  const bySession = new Map();
  for (const r of rows) {
    const key = `${r.sessionDate} ${r.sessionStart}`;
    if (!bySession.has(key)) bySession.set(key, { sessionDate: r.sessionDate, sessionStart: r.sessionStart, students: [] });
    bySession.get(key).students.push({ name: r.user?.name, gradeLevel: r.user?.gradeLevel, minutes: r.minutes, joinedAt: r.firstJoinedAt });
  }
  res.json({ enrolled, sessions: [...bySession.values()] });
});

router.get('/:id/recordings', async (req, res) => {
  const { t } = await access(req);
  if (!liveVideoEnabled()) return res.json({ recordings: [] });
  res.json({ recordings: await listRecordings(roomNameFor(t._id)) });
});

router.get('/:id/recordings/:recId', async (req, res) => {
  const { t } = await access(req);
  if (!liveVideoEnabled()) throw new HttpError(404, 'Recordings are not enabled');
  // Make sure the recording belongs to this tutorial's room
  const recs = await listRecordings(roomNameFor(t._id));
  if (!recs.some((r) => r.id === req.params.recId)) throw new HttpError(404, 'Recording not found');
  res.json(await recordingLink(req.params.recId));
});

export default router;
