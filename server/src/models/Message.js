import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    hidden: { type: Boolean, default: false }, // hidden by an admin
    // Safety checks: messages to or from students that share contact details are flagged for an admin to look at
    autoFlags: [String],
    reports: [{ by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, reason: String, at: Date, _id: false }],
    reviewedAt: Date, // an admin looked at the flags/reports
  },
  { timestamps: true }
);
messageSchema.index({ conversation: 1, createdAt: 1 });
messageSchema.index({ reviewedAt: 1, 'reports.0': 1 });

export default mongoose.model('Message', messageSchema);
