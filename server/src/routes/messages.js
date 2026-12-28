import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import Enrollment from '../models/Enrollment.js';
import Tutorial from '../models/Tutorial.js';
import User from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { HttpError } from '../utils.js';
import { logAdmin } from './admin.js';
import { notifyNewMessage } from '../services/messageEmails.js';
import { CHECKED_FILTER, teacherChecked } from '../services/teacherFee.js';

const router = Router();
router.use(requireAuth);
const sendLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, limit: 40, keyGenerator: (req) => String(req.user._id),
  message: { message: 'You are sending messages very quickly. Please wait a few minutes.' }, validate: false,
});

const id = (x) => String(x?._id ?? x);
const PEOPLE = 'name role gradeLevel';

// ---- who is linked to whom (only through active classes) ----
async function activeEnrollments(filter) {
  return Enrollment.find({ ...filter, status: 'active' }).populate('tutorial', 'title teacher subject');
}

/** People this user may start a conversation with, with the class that links them. */
async function contactsFor(user) {
  const out = new Map(); // userId -> { user, via: [tuition titles] }
  const add = (u, via) => {
    if (!u || u.disabled || u.deletedAt || id(u) === id(user)) return;
    const k = id(u);
    if (!out.has(k)) out.set(k, { _id: k, name: u.name, role: u.role, gradeLevel: u.gradeLevel, via: [] });
    if (via && !out.get(k).via.includes(via)) out.get(k).via.push(via);
  };
  if (user.role === 'teacher') {
    // A teacher who isn't checked yet (or is suspended) can only talk to the onlinetuitionzm team
    if (!teacherChecked(user)) return [];
    const mine = await Tutorial.find({ teacher: user._id }).select('_id title');
    const enr = await Enrollment.find({ tutorial: { $in: mine.map((t) => t._id) }, status: 'active' }).populate('student', `${PEOPLE} disabled deletedAt`).populate('tutorial', 'title');
    const studentIds = enr.map((e) => e.student?._id).filter(Boolean);
    const parents = await User.find({ children: { $in: studentIds }, role: 'parent' }).select(`${PEOPLE} children disabled deletedAt`);
    for (const e of enr) {
      add(e.student, e.tutorial?.title);
      for (const p of parents) if (p.children.some((c) => id(c) === id(e.student))) add(p, `${e.tutorial?.title} (parent of ${e.student.name.split(' ')[0]})`);
    }
  } else if (user.role === 'student' || user.role === 'parent') {
    const students = user.role === 'student' ? [user._id] : user.children || [];
    const enr = await activeEnrollments({ student: { $in: students } });
    const teachers = await User.find({ _id: { $in: enr.map((e) => e.tutorial?.teacher).filter(Boolean) }, ...CHECKED_FILTER }).select(`${PEOPLE} disabled deletedAt`);
    for (const e of enr) add(teachers.find((t) => id(t) === id(e.tutorial?.teacher)), e.tutorial?.title);
  }
  return [...out.values()];
}

/** Tuitions whose class board this user can read, and whether they may post on it. */
async function classBoards(user) {
  if (user.role === 'teacher') {
    if (!teacherChecked(user)) return [];
    return (await Tutorial.find({ teacher: user._id, published: true }).select('_id title')).map((t) => ({ tutorial: t, canPost: true }));
  }
  if (user.role === 'admin') return [];
  const students = user.role === 'student' ? [user._id] : user.children || [];
  const enr = await activeEnrollments({ student: { $in: students } });
  const seen = new Map();
  for (const e of enr) if (e.tutorial && !seen.has(id(e.tutorial))) seen.set(id(e.tutorial), { tutorial: e.tutorial, canPost: false });
  return [...seen.values()];
}

/** Can this user read the conversation, and may they write in it? */
async function access(user, conv) {
  const isParticipant = conv.participants.some((p) => id(p) === id(user));
  if (user.role === 'admin') return { read: true, write: conv.kind !== 'class', role: isParticipant ? 'participant' : 'moderator' };
  if (conv.kind === 'class') {
    const boards = await classBoards(user);
    const b = boards.find((x) => id(x.tutorial) === id(conv.tutorial));
    return b ? { read: true, write: b.canPost, role: b.canPost ? 'teacher' : 'reader' } : { read: false };
  }
  if (isParticipant) return { read: true, write: true, role: 'participant' };
  if (user.role === 'parent' && conv.student && (user.children || []).some((c) => id(c) === id(conv.student))) {
    return { read: true, write: false, role: 'parent' };
  }
  return { read: false };
}

const myRead = (conv, user) => conv.reads.find((r) => id(r.user) === id(user))?.at;
const isUnread = (conv, user) => conv.lastMessageAt && id(conv.lastSender) !== id(user) && (!myRead(conv, user) || conv.lastMessageAt > myRead(conv, user));

async function summarise(convs, user) {
  return convs.map((c) => {
    const others = (c.participants || []).filter((p) => id(p) !== id(user));
    let title;
    if (c.kind === 'class') title = `${c.tutorial?.title || 'Class'} · class notices`;
    else if (c.kind === 'support') title = user.role === 'admin' ? `Support: ${others.map((p) => p.name).join(', ')}` : 'onlinetuitionzm team';
    else title = others.map((p) => p.name).join(', ') || 'Conversation';
    const overseen = c.kind === 'direct' && !c.participants.some((p) => id(p) === id(user));
    return {
      _id: c._id, kind: c.kind, title: overseen ? c.participants.map((p) => p.name).join(' and ') : title,
      overseen, people: c.participants.map((p) => ({ _id: p._id, name: p.name, role: p.role })),
      tutorial: c.tutorial ? { _id: c.tutorial._id, title: c.tutorial.title } : null,
      lastMessageAt: c.lastMessageAt, lastText: c.lastText, unread: Boolean(isUnread(c, user)),
    };
  });
}

/** Every conversation this user can see. */
async function visibleConversations(user) {
  const or = [{ participants: user._id }];
  if (user.role === 'parent' && user.children?.length) or.push({ kind: 'direct', student: { $in: user.children } });
  if (user.role === 'admin') or.push({ kind: 'support' });
  const boards = await classBoards(user);
  if (boards.length) or.push({ kind: 'class', tutorial: { $in: boards.map((b) => b.tutorial._id) } });
  return Conversation.find({ $or: or, lastMessageAt: { $ne: null } })
    .populate('participants', PEOPLE).populate('tutorial', 'title').sort({ lastMessageAt: -1 }).limit(200);
}

// ---- contact-detail check for conversations with students ----
const CONTACT_PATTERNS = [
  ['phone number', /(?:\+?260|\b0)[\s-]?\d{2}[\s-]?\d{3}[\s-]?\d{3,4}\b|\b\d{9,}\b/],
  ['email address', /[^\s@]+@[^\s@]+\.[a-z]{2,}/i],
  ['outside chat app', /\b(whats\s?app|telegram|signal|snap(chat)?|instagram|insta|tiktok|facebook|messenger|fb)\b/i],
  ['meeting in person', /\b(meet (me|up)|my (house|place|home)|come to)\b/i],
];
const contactFlags = (text) => {
  const flags = CONTACT_PATTERNS.filter(([, rx]) => rx.test(text)).map(([name]) => name);
  // Phone numbers written with spaces, dots or dashes: 0977 123 456, +260-97-712-3456
  if (!flags.includes('phone number') && /(?:\+?260|0)\d{8,9}|\d{9,}/.test(text.replace(/[\s\-.()]/g, ''))) flags.unshift('phone number');
  return flags;
};

async function involvesStudent(conv) {
  if (conv.kind === 'class') return true;
  if (conv.student) return true;
  return false;
}

async function post(conv, user, text) {
  const body = String(text || '').trim();
  if (!body) throw new HttpError(400, 'Write a message first');
  if (body.length > 2000) throw new HttpError(400, 'Messages can be up to 2,000 characters');
  const autoFlags = user.role !== 'admin' && (await involvesStudent(conv)) ? contactFlags(body) : [];
  const msg = await Message.create({ conversation: conv._id, sender: user._id, body, autoFlags });
  conv.lastMessageAt = msg.createdAt;
  conv.lastSender = user._id;
  conv.lastText = body.slice(0, 120);
  conv.reads = [...conv.reads.filter((r) => id(r.user) !== id(user)), { user: user._id, at: msg.createdAt }];
  await conv.save();
  // Email the people it's for, without making the sender wait
  notifyNewMessage(conv._id, user, body).catch((err) => console.error('Message emails failed:', err.message));
  return msg;
}

const shape = (m, viewer) => ({
  _id: m._id, body: m.hidden ? (viewer.role === 'admin' ? m.body : 'This message was removed by onlinetuitionzm.') : m.body,
  hidden: m.hidden, createdAt: m.createdAt,
  sender: m.sender ? { _id: m.sender._id, name: m.sender.name, role: m.sender.role } : null,
  mine: id(m.sender) === id(viewer),
  reported: m.reports.some((r) => id(r.by) === id(viewer)),
  ...(viewer.role === 'admin' ? { autoFlags: m.autoFlags, reports: m.reports.length } : {}),
});

// ---- routes ----
router.get('/unread', async (req, res) => {
  const convs = await visibleConversations(req.user);
  res.json({ unread: convs.filter((c) => isUnread(c, req.user)).length });
});

router.get('/contacts', async (req, res) => {
  const [contacts, boards] = await Promise.all([contactsFor(req.user), classBoards(req.user)]);
  res.json({
    contacts: contacts.sort((a, b) => a.name.localeCompare(b.name)),
    boards: boards.filter((b) => b.canPost).map((b) => ({ _id: b.tutorial._id, title: b.tutorial.title })),
    support: req.user.role !== 'admin',
  });
});

router.get('/conversations', async (req, res) => {
  res.json({ conversations: await summarise(await visibleConversations(req.user), req.user) });
});

// Start (or reopen) a conversation: { to: userId } | { support: true } | { classOf: tutorialId }
router.post('/conversations', sendLimiter, async (req, res) => {
  const me = req.user;
  let conv;
  if (req.body.support) {
    if (me.role === 'admin') throw new HttpError(400, 'Choose who to write to');
    conv = await Conversation.findOne({ kind: 'support', participants: me._id });
    if (!conv) conv = await Conversation.create({ kind: 'support', participants: [me._id] });
  } else if (req.body.classOf) {
    if (!teacherChecked(me)) throw new HttpError(403, 'Class notices open once your class is live');
    const t = await Tutorial.findOne({ _id: req.body.classOf, teacher: me._id });
    if (!t) throw new HttpError(403, 'Only the teacher can post class notices');
    conv = await Conversation.findOne({ kind: 'class', tutorial: t._id });
    if (!conv) conv = await Conversation.create({ kind: 'class', tutorial: t._id, participants: [me._id] });
  } else {
    const other = await User.findById(req.body.to).select(`${PEOPLE} disabled deletedAt`);
    if (!other || other.disabled || other.deletedAt) throw new HttpError(404, 'That person is not available');
    if (me.role === 'admin') {
      // The team writes to someone through their support conversation
      conv = await Conversation.findOne({ kind: 'support', participants: other._id });
      if (!conv) conv = await Conversation.create({ kind: 'support', participants: [other._id] });
    } else {
      const allowed = (await contactsFor(me)).some((c) => c._id === id(other));
      if (!allowed) throw new HttpError(403, 'You can only message teachers, students and parents from your classes');
      const pairKey = [id(me), id(other)].sort().join(':');
      conv = await Conversation.findOne({ pairKey });
      if (!conv) {
        const student = me.role === 'student' ? me._id : other.role === 'student' ? other._id : undefined;
        conv = await Conversation.create({ kind: 'direct', participants: [me._id, other._id], pairKey, student, tutorial: req.body.tutorialId || undefined });
      }
    }
  }
  if (req.body.text) await post(conv, me, req.body.text);
  res.status(201).json({ conversationId: conv._id });
});

router.get('/conversations/:id', async (req, res) => {
  const conv = await Conversation.findById(req.params.id).populate('participants', PEOPLE).populate('tutorial', 'title');
  if (!conv) throw new HttpError(404, 'Conversation not found');
  const can = await access(req.user, conv);
  if (!can.read) throw new HttpError(403, "You can't see this conversation");
  const since = req.query.after ? new Date(req.query.after) : null;
  const messages = await Message.find({ conversation: conv._id, ...(since && !isNaN(since) ? { createdAt: { $gt: since } } : {}) })
    .populate('sender', 'name role').sort({ createdAt: -1 }).limit(200);
  // Mark as read for people in it (a parent or admin looking in doesn't change the participants' unread state)
  if (conv.lastMessageAt && (can.role === 'participant' || can.role === 'reader' || can.role === 'teacher' || req.user.role === 'admin' || can.role === 'parent')) {
    await Conversation.updateOne({ _id: conv._id }, { $pull: { reads: { user: req.user._id } } });
    await Conversation.updateOne({ _id: conv._id }, { $push: { reads: { user: req.user._id, at: new Date() } } });
  }
  const [summary] = await summarise([conv], req.user);
  const hasStudent = Boolean(conv.student) || conv.kind === 'class';
  res.json({
    conversation: { ...summary, canWrite: can.write, viewerRole: can.role, supervised: hasStudent },
    messages: messages.reverse().map((m) => shape(m, req.user)),
  });
});

router.post('/conversations/:id/messages', sendLimiter, async (req, res) => {
  const conv = await Conversation.findById(req.params.id);
  if (!conv) throw new HttpError(404, 'Conversation not found');
  const can = await access(req.user, conv);
  if (!can.write) throw new HttpError(403, conv.kind === 'class' ? 'Only the teacher posts class notices. Message the teacher directly instead.' : "You can read this conversation but can't write in it");
  // A direct conversation stays open only while the two are still linked by a class
  if (conv.kind === 'direct' && req.user.role !== 'admin') {
    const other = conv.participants.find((p) => id(p) !== id(req.user));
    const still = (await contactsFor(req.user)).some((c) => c._id === id(other));
    if (!still) throw new HttpError(403, 'You are no longer in a class together, so this conversation is closed. You can still message the onlinetuitionzm team.');
  }
  const msg = await post(conv, req.user, req.body.text);
  await msg.populate('sender', 'name role');
  res.status(201).json({ message: shape(msg, req.user) });
});

router.post('/messages/:id/report', async (req, res) => {
  const msg = await Message.findById(req.params.id);
  if (!msg) throw new HttpError(404, 'Message not found');
  const conv = await Conversation.findById(msg.conversation);
  if (!(await access(req.user, conv)).read) throw new HttpError(403, "You can't see this message");
  if (id(msg.sender) === id(req.user)) throw new HttpError(400, "You can't report your own message");
  if (!msg.reports.some((r) => id(r.by) === id(req.user))) {
    msg.reports.push({ by: req.user._id, reason: String(req.body.reason || '').trim().slice(0, 300), at: new Date() });
    msg.reviewedAt = undefined;
    await msg.save();
  }
  res.json({ ok: true });
});

// ---- admin moderation ----
router.get('/admin/flagged', requireRole('admin'), async (req, res) => {
  const filter = req.query.all ? { $or: [{ 'reports.0': { $exists: true } }, { 'autoFlags.0': { $exists: true } }] }
    : { reviewedAt: null, $or: [{ 'reports.0': { $exists: true } }, { 'autoFlags.0': { $exists: true } }] };
  const msgs = await Message.find(filter).populate('sender', 'name role email').populate('reports.by', 'name role').sort({ createdAt: -1 }).limit(200);
  const convs = await Conversation.find({ _id: { $in: msgs.map((m) => m.conversation) } }).populate('participants', 'name role').populate('tutorial', 'title');
  res.json({
    items: msgs.map((m) => {
      const c = convs.find((x) => id(x) === id(m.conversation));
      return {
        _id: m._id, body: m.body, hidden: m.hidden, createdAt: m.createdAt, reviewedAt: m.reviewedAt,
        sender: m.sender, autoFlags: m.autoFlags, reports: m.reports.map((r) => ({ by: r.by?.name, role: r.by?.role, reason: r.reason, at: r.at })),
        conversation: c ? { _id: c._id, kind: c.kind, people: c.participants.map((p) => `${p.name} (${p.role})`), tutorial: c.tutorial?.title } : null,
      };
    }),
  });
});

router.patch('/admin/messages/:id', requireRole('admin'), async (req, res) => {
  const msg = await Message.findById(req.params.id).populate('sender', 'name');
  if (!msg) throw new HttpError(404, 'Message not found');
  if (typeof req.body.hidden === 'boolean') msg.hidden = req.body.hidden;
  if (req.body.reviewed) msg.reviewedAt = new Date();
  await msg.save();
  await logAdmin(req, msg.hidden ? 'message.hide' : 'message.review', { type: 'message', id: msg._id, summary: `${typeof req.body.hidden === 'boolean' ? (msg.hidden ? 'Removed' : 'Restored') : 'Reviewed'} a message from ${msg.sender?.name}` });
  res.json({ ok: true });
});

export default router;
