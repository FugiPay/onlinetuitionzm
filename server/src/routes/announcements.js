import { Router } from 'express';
import Announcement, { AUDIENCES, TONES } from '../models/Announcement.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import { HttpError } from '../utils.js';
import { logAdmin } from './admin.js';

const router = Router();
const TONE_ORDER = { urgent: 0, warning: 1, success: 2, info: 3 };

// Public: the banners this visitor should see right now
router.get('/', optionalAuth, async (req, res) => {
  const now = new Date();
  const who = req.user ? req.user.role : 'visitors';
  const list = await Announcement.find({
    active: true,
    $and: [
      { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
      { $or: [{ endsAt: null }, { endsAt: { $gt: now } }] },
    ],
  }).sort({ createdAt: -1 }).limit(20);
  const mine = list
    .filter((a) => !a.audience.length || a.audience.includes(who) || who === 'admin')
    .sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone])
    .slice(0, 3)
    .map((a) => ({ _id: a._id, message: a.message, linkUrl: a.linkUrl, linkLabel: a.linkLabel, tone: a.tone, dismissible: a.dismissible, version: a.updatedAt }));
  res.json({ announcements: mine });
});

// Admin management
const admin = Router();
admin.use(requireAuth, requireRole('admin'));

function clean(body) {
  const message = String(body.message || '').trim();
  if (!message) throw new HttpError(400, 'Write the announcement');
  if (message.length > 280) throw new HttpError(400, 'Keep it to 280 characters so it fits on a phone');
  const linkUrl = String(body.linkUrl || '').trim();
  if (linkUrl && !/^\/(?!\/)/.test(linkUrl) && !/^https:\/\//i.test(linkUrl)) {
    throw new HttpError(400, 'The link must be a page on the site (starting with /) or a full address starting with https://');
  }
  const date = (v) => (v ? new Date(v) : null);
  const startsAt = date(body.startsAt);
  const endsAt = date(body.endsAt);
  if ((startsAt && isNaN(startsAt)) || (endsAt && isNaN(endsAt))) throw new HttpError(400, 'Check the dates');
  if (startsAt && endsAt && endsAt <= startsAt) throw new HttpError(400, 'The end must be after the start');
  return {
    message,
    linkUrl: linkUrl || undefined,
    linkLabel: linkUrl ? String(body.linkLabel || '').trim().slice(0, 40) || 'Find out more' : undefined,
    tone: TONES.includes(body.tone) ? body.tone : 'info',
    audience: (Array.isArray(body.audience) ? body.audience : []).filter((a) => AUDIENCES.includes(a)),
    startsAt, endsAt,
    dismissible: body.dismissible !== false,
    active: body.active !== false,
  };
}

admin.get('/', async (_req, res) => {
  res.json({ announcements: await Announcement.find().populate('createdBy', 'name').sort({ createdAt: -1 }).limit(100) });
});
admin.post('/', async (req, res) => {
  const a = await Announcement.create({ ...clean(req.body), createdBy: req.user._id });
  await logAdmin(req, 'announcement.create', { type: 'announcement', id: a._id, summary: `Posted an announcement: "${a.message.slice(0, 80)}"` });
  res.status(201).json({ announcement: a });
});
admin.patch('/:id', async (req, res) => {
  const a = await Announcement.findById(req.params.id);
  if (!a) throw new HttpError(404, 'Announcement not found');
  if (Object.keys(req.body).length === 1 && typeof req.body.active === 'boolean') a.active = req.body.active;
  else Object.assign(a, clean({ ...a.toObject(), ...req.body }));
  await a.save();
  await logAdmin(req, 'announcement.update', { type: 'announcement', id: a._id, summary: `${a.active ? 'Updated' : 'Switched off'} the announcement "${a.message.slice(0, 80)}"` });
  res.json({ announcement: a });
});
admin.delete('/:id', async (req, res) => {
  const a = await Announcement.findByIdAndDelete(req.params.id);
  if (!a) throw new HttpError(404, 'Announcement not found');
  await logAdmin(req, 'announcement.delete', { type: 'announcement', id: a._id, summary: `Deleted the announcement "${a.message.slice(0, 80)}"` });
  res.json({ ok: true });
});

export { admin as adminAnnouncements };
export default router;
