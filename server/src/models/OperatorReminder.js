import mongoose from 'mongoose';

// Reminder emails sent through the operator access, for the limits and the activity log
const operatorReminderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    template: { type: String, required: true },
  },
  { timestamps: true }
);
operatorReminderSchema.index({ createdAt: -1 });

export default mongoose.model('OperatorReminder', operatorReminderSchema);
