import mongoose from 'mongoose';

const enrollmentSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tutorial: { type: mongoose.Schema.Types.ObjectId, ref: 'Tutorial', required: true },
    status: { type: String, enum: ['pending_payment', 'active', 'expired', 'cancelled'], default: 'pending_payment' },
    paidUntil: Date, // monthly tutorials: access lasts until this date (plus a short grace period)
    payment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
    activatedAt: Date,
  },
  { timestamps: true }
);

enrollmentSchema.index({ student: 1, tutorial: 1 }, { unique: true });

export default mongoose.model('Enrollment', enrollmentSchema);
