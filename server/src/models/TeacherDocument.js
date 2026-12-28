import mongoose from 'mongoose';

export const DOC_KINDS = { nrc: 'NRC', qualification: 'Qualification', experience: 'Proof of experience' };

// Teacher verification documents. The file is encrypted (services/teacherDocs.js) and only admins can open it.
// deleteAfter is set when an admin decides on the application; MongoDB removes the document then.
const teacherDocumentSchema = new mongoose.Schema(
  {
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: Object.keys(DOC_KINDS), required: true },
    fileName: { type: String, trim: true, maxlength: 120 },
    mime: { type: String, required: true },
    size: Number,
    data: { type: Buffer, required: true, select: false }, // AES-256-GCM ciphertext
    iv: { type: Buffer, required: true, select: false },
    tag: { type: Buffer, required: true, select: false },
    deleteAfter: Date,
  },
  { timestamps: true }
);
teacherDocumentSchema.index({ deleteAfter: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('TeacherDocument', teacherDocumentSchema);
