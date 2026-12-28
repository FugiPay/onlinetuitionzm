import express, { Router } from 'express';
import TeacherDocument, { DOC_KINDS } from '../models/TeacherDocument.js';
import User from '../models/User.js';
import Payment from '../models/Payment.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { HttpError } from '../utils.js';
import { checkUpload, decrypt, encrypt, KEEP_DAYS_AFTER_DECISION, MAX_DOC_BYTES, MAX_DOCS_PER_TEACHER } from '../services/teacherDocs.js';
import { logAdmin } from './admin.js';

const router = Router();
router.use(requireAuth);
const meta = (d) => ({ _id: d._id, kind: d.kind, label: DOC_KINDS[d.kind], fileName: d.fileName, mime: d.mime, size: d.size, createdAt: d.createdAt, deleteAfter: d.deleteAfter });

// ---- the teacher's own documents ----
router.get('/mine', requireRole('teacher'), async (req, res) => {
  const c = req.user.teacherChecks || {};
  res.json({
    documents: (await TeacherDocument.find({ teacher: req.user._id }).sort({ createdAt: 1 })).map(meta),
    kinds: DOC_KINDS,
    checksDone: Boolean(c.nrc && c.qualification && c.call),
  });
});

// Body is the file itself; ?kind=nrc|qualification|experience, X-File-Name header
router.post('/mine', requireRole('teacher'), express.raw({ type: () => true, limit: MAX_DOC_BYTES + 1024 }), async (req, res) => {
  const c = req.user.teacherChecks || {};
  const checksDone = c.nrc && c.qualification && c.call;
  // Applicants upload; teachers approved before the checks began can upload until their checks are done
  const open = ['pending_payment', 'pending_approval', 'awaiting_fee'].includes(req.user.teacherStatus) || (req.user.teacherStatus === 'active' && !checksDone);
  if (!open) throw new HttpError(409, req.user.teacherStatus === 'active' ? 'Your checks are complete. Contact us if you need to send another document.' : 'Your application has been decided. Contact us if you need to send another document.');
  const kind = String(req.query.kind || '');
  if (!DOC_KINDS[kind]) throw new HttpError(400, 'Choose what kind of document this is');
  if ((await TeacherDocument.countDocuments({ teacher: req.user._id })) >= MAX_DOCS_PER_TEACHER) {
    throw new HttpError(409, 'You have uploaded the maximum number of documents. Remove one first.');
  }
  const buf = Buffer.isBuffer(req.body) ? req.body : null;
  const mime = checkUpload(buf);
  const fileName = decodeURIComponent(String(req.get('X-File-Name') || 'document')).replace(/[^\w .()-]/g, '_').slice(0, 120);
  // Already-approved teachers: their documents are deleted after the same period as everyone else's
  const deleteAfter = req.user.teacherStatus === 'active' ? new Date(Date.now() + KEEP_DAYS_AFTER_DECISION * 86400000) : undefined;
  const doc = await TeacherDocument.create({ teacher: req.user._id, kind, fileName, mime, size: buf.length, deleteAfter, ...encrypt(buf) });
  res.status(201).json({ document: meta(doc) });
});

router.delete('/mine/:id', requireRole('teacher'), async (req, res) => {
  const doc = await TeacherDocument.findOneAndDelete({ _id: req.params.id, teacher: req.user._id });
  if (!doc) throw new HttpError(404, 'Document not found');
  res.json({ ok: true });
});

// ---- admins ----
router.get('/teacher/:teacherId', requireRole('admin'), async (req, res) => {
  const [docs, teacher, fee] = await Promise.all([
    TeacherDocument.find({ teacher: req.params.teacherId }).sort({ createdAt: 1 }),
    User.findOne({ _id: req.params.teacherId, role: 'teacher' }).select('teacherChecks teacherFeeWaivedAt phone'),
    Payment.findOne({ user: req.params.teacherId, purpose: 'teacher_onboarding', status: { $in: ['successful', 'refunded'] } }).sort({ createdAt: -1 }).select('status amount currency'),
  ]);
  if (!teacher) throw new HttpError(404, 'Teacher not found');
  res.json({
    documents: docs.map(meta),
    checks: teacher.teacherChecks || {},
    phone: teacher.phone,
    fee: fee ? { status: fee.status, amount: fee.amount, currency: fee.currency } : null,
    feeWaived: Boolean(teacher.teacherFeeWaivedAt),
  });
});

router.get('/:id/file', requireRole('admin'), async (req, res) => {
  const doc = await TeacherDocument.findById(req.params.id).select('+data +iv +tag');
  if (!doc) throw new HttpError(404, 'Document not found (it may have been deleted after the decision)');
  const teacher = await User.findById(doc.teacher).select('name');
  await logAdmin(req, 'teacher_doc.view', { type: 'user', id: doc.teacher, summary: `Opened ${teacher?.name || 'a teacher'}'s ${DOC_KINDS[doc.kind]} document` });
  res.setHeader('Content-Type', doc.mime);
  res.setHeader('Content-Disposition', `inline; filename="${doc.fileName.replace(/"/g, '')}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(decrypt(doc));
});

export default router;
