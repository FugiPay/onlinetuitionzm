import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    password: { type: String, required: true, minlength: 6, select: false },
    role: { type: String, enum: ['student', 'teacher', 'parent', 'admin'], required: true },
    // Parents: the student accounts they follow and pay for
    children: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    // Students: short code a parent enters to link to this child
    parentLinkCode: { type: String, index: { unique: true, sparse: true }, select: false },
    // Students
    gradeLevel: { type: String, trim: true },
    guardianName: { type: String, trim: true },
    guardianPhone: { type: String, trim: true },
    // Teachers
    subjects: [{ type: String, trim: true }],
    bio: { type: String, trim: true, maxlength: 1000 },
    // Since 1.26: pending_approval (applying: documents, checks, call) -> awaiting_fee (approved, fee due) -> active.
    // pending_payment is the old first step (pay before review); migrations.js moves those to pending_approval.
    // Since 1.28: pending_approval = signed up, can prepare classes, hidden from families until checked (NRC + call);
    // active = checked and approved. The fee is separate (due after the first paying student).
    // awaiting_fee (1.26-1.27) and pending_payment (before 1.26) are old values that migrations.js moves.
    teacherStatus: { type: String, enum: ['pending_approval', 'awaiting_fee', 'active', 'rejected', 'suspended', 'pending_payment'] },
    ratingAvg: Number, // teachers: average across all their tuitions
    ratingCount: Number,
    teacherFeeDueAt: Date, // since 1.28: set when their first student pays
    teacherFeePaidAt: Date,
    teacherFeeEmailAt: Date, // "your fee is now due" email
    teacherFeeWaivedAt: Date, // an admin approved this teacher without the onboarding fee
    whatsappMessagedAt: Date, // admin opened a WhatsApp message to this teacher (1.31)
    whatsappMessageStep: String,
    teacherApprovalEmailAt: Date, // when the "you're approved" email went out
    // Admin's review checklist for a teacher application
    teacherChecks: {
      nrc: { type: Boolean, default: false },
      qualification: { type: Boolean, default: false }, // qualification or proof of experience
      call: { type: Boolean, default: false },
      note: { type: String, trim: true, maxlength: 1000 },
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      at: Date,
    },
    disabledReason: { type: String, trim: true }, // why an admin suspended the account
    deletedAt: Date, // account deleted by an admin: personal details removed, records kept
    teacherReviewNote: { type: String, trim: true }, // reason shown to the teacher if rejected or suspended
    disabled: { type: Boolean, default: false },
    passwordChangedAt: Date, // sign-ins from before this moment stop working
    // Terms and consent, recorded at sign-up (accounts made before v1.11 have none)
    termsVersion: String,
    termsAcceptedAt: Date,
    guardianConsentAt: Date, // students: a parent or guardian agreed
    // Sign-up checks. Only accounts created since v1.11 have verificationRequired, so older accounts are never held back.
    verificationRequired: { type: Boolean, default: false },
    emailVerifiedAt: Date,
    phoneVerifiedAt: Date,
    googleId: { type: String, index: { unique: true, sparse: true }, select: false },
    smsReminders: { type: Boolean, default: true },
    emailReminders: { type: Boolean, default: true }, // reminder emails about unfinished sign-up steps
    signupSource: { type: String, trim: true, maxlength: 40 }, // invite code from ?from= at sign-up
    emailOnMessage: { type: Boolean, default: true }, // email me when a new message arrives // admin can block any account from signing in
    // Where this teacher's share of student payments settles (a Flutterwave subaccount)
    payout: {
      method: { type: String, enum: ['bank', 'mobile_money'], default: 'bank' },
      country: String,
      bankCode: String,
      bankName: String,
      accountNumber: { type: String, select: false },
      accountLast4: String,
      accountName: String,
      subaccountId: String, // RS_xxx, used to split payments
      flwSubaccountNumericId: Number, // used to update the subaccount
      updatedAt: Date,
    },
  },
  { timestamps: true }
);

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
  if (!this.isNew) this.passwordChangedAt = new Date();
});

userSchema.methods.checkPassword = function checkPassword(plain) {
  return bcrypt.compare(plain, this.password);
};

userSchema.methods.hasPayout = function hasPayout() {
  return Boolean(this.payout?.subaccountId);
};

userSchema.methods.toPublic = function toPublic() {
  const { password, googleId, __v, ...rest } = this.toObject();
  // The admin's review note stays with admins (see GET /api/teacher-docs/teacher/:id)
  if (rest.teacherChecks) rest.teacherChecks = { nrc: rest.teacherChecks.nrc, qualification: rest.teacherChecks.qualification, call: rest.teacherChecks.call, at: rest.teacherChecks.at };
  return rest;
};

export default mongoose.model('User', userSchema);
