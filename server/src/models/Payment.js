import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    purpose: { type: String, enum: ['enrollment', 'teacher_onboarding'], required: true },
    tutorial: { type: mongoose.Schema.Types.ObjectId, ref: 'Tutorial' },
    enrollment: { type: mongoose.Schema.Types.ObjectId, ref: 'Enrollment' },
    amount: { type: Number, required: true },
    currency: { type: String, required: true },
    txRef: { type: String, required: true, unique: true },
    status: { type: String, enum: ['pending', 'successful', 'failed', 'refunded'], default: 'pending' },
    refund: {
      amount: Number,
      reason: String,
      flwRefundId: String,
      flwStatus: String,
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      at: Date,
    },
    // Split settlement (enrollment payments)
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    billing: { type: String, enum: ['one_off', 'monthly', 'term'] }, // one_off: payments made before v1.6
    periodStart: Date, // monthly: the month this payment covers
    periodEnd: Date,
    subaccountId: String,
    commissionPercent: Number,
    platformAmount: Number,
    teacherAmount: Number, // before Flutterwave's processing fees
    flwTransactionId: String,
    flwRef: String,
    paymentType: String,
    paidAt: Date,
    // Why it didn't go through, e.g. Flutterwave refused to open the checkout
    error: { message: String, at: Date },
  },
  { timestamps: true }
);

export default mongoose.model('Payment', paymentSchema);
