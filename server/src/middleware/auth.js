import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import User from '../models/User.js';
import { HttpError } from '../utils.js';

export function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, config.jwtSecret, { expiresIn: '7d' });
}

async function loadUser(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const user = await User.findById(payload.sub);
    if (!user || user.disabled) return null;
    // A password change signs out every other device
    if (user.passwordChangedAt && payload.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) return null;
    return user;
  } catch {
    return null;
  }
}

export async function optionalAuth(req, _res, next) {
  req.user = await loadUser(req);
  next();
}

export async function requireAuth(req, _res, next) {
  req.user = await loadUser(req);
  if (!req.user) throw new HttpError(401, 'Please log in');
  next();
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user?.role)) throw new HttpError(403, 'You do not have access to this');
  next();
};

/** Teachers who may prepare classes: everyone who signed up, until rejected or suspended */
export function requireTeacherCanPrepare(req, _res, next) {
  if (req.user?.role !== 'teacher') throw new HttpError(403, 'Teachers only');
  if (req.user.teacherStatus === 'rejected') throw new HttpError(403, 'Your teacher application was not approved');
  if (req.user.teacherStatus === 'suspended') throw new HttpError(403, 'Your teacher account is suspended');
  next();
}

export function requireActiveTeacher(req, _res, next) {
  if (req.user?.role !== 'teacher') throw new HttpError(403, 'Teachers only');
  const messages = {
    pending_payment: 'Your teacher application is being reviewed',
    pending_approval: 'Your teacher application is being reviewed',
    awaiting_fee: "You're approved. Pay the onboarding fee to start hosting tuitions",
    rejected: 'Your teacher application was not approved',
    suspended: 'Your teacher account is suspended',
  };
  if (req.user.teacherStatus !== 'active') throw new HttpError(403, messages[req.user.teacherStatus] || 'Not allowed');
  next();
}
