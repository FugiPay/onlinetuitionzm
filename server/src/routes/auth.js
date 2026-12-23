import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import User from '../models/User.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { HttpError, pick } from '../utils.js';

const router = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 50 });

router.post('/register', limiter, async (req, res) => {
  const { role } = req.body;
  if (!['student', 'teacher', 'parent'].includes(role)) throw new HttpError(400, 'Choose student, parent or teacher');
  const fields = ['name', 'email', 'phone', 'password'];
  if (role === 'student') fields.push('gradeLevel', 'guardianName', 'guardianPhone');
  if (role === 'teacher') fields.push('subjects', 'bio');
  const data = pick(req.body, fields);
  if (!data.password || data.password.length < 6) throw new HttpError(400, 'Password must be at least 6 characters');
  if (await User.exists({ email: String(data.email || '').toLowerCase() })) {
    throw new HttpError(409, 'An account with this email already exists');
  }
  const user = await User.create({
    ...data,
    role,
    teacherStatus: role === 'teacher' ? 'pending_payment' : undefined,
  });
  res.status(201).json({ token: signToken(user), user: user.toPublic() });
});

router.post('/login', limiter, async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: String(email || '').toLowerCase() }).select('+password');
  if (!user || !(await user.checkPassword(String(password || '')))) {
    throw new HttpError(401, 'Wrong email or password');
  }
  if (user.disabled) throw new HttpError(403, 'This account has been suspended. Please contact onlinetuitionzm.');
  res.json({ token: signToken(user), user: user.toPublic() });
});

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user.toPublic() }));

router.patch('/me', requireAuth, async (req, res) => {
  const fields = ['name', 'phone', 'smsReminders'];
  if (req.user.role === 'student') fields.push('gradeLevel', 'guardianName', 'guardianPhone');
  if (req.user.role === 'teacher') fields.push('subjects', 'bio');
  Object.assign(req.user, pick(req.body, fields));
  await req.user.save();
  res.json({ user: req.user.toPublic() });
});

export default router;
