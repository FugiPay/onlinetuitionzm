import mongoose from 'mongoose';

// One row per reminder sent; the unique index stops duplicates even with several server instances
const reminderLogSchema = new mongoose.Schema(
  {
    tutorial: { type: mongoose.Schema.Types.ObjectId, ref: 'Tutorial', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    sessionDate: { type: String, required: true },
    startTime: { type: String, required: true },
    to: String,
    status: { type: String, enum: ['sending', 'sent', 'failed', 'skipped'], default: 'sending' },
    error: String,
  },
  { timestamps: true }
);
reminderLogSchema.index({ tutorial: 1, user: 1, sessionDate: 1, startTime: 1 }, { unique: true });

export default mongoose.model('ReminderLog', reminderLogSchema);
