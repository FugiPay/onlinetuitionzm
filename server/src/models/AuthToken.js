import mongoose from 'mongoose';

/** One-time links and codes: password resets now, sign-up checks later. Only hashes are stored. */
const authTokenSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    purpose: { type: String, enum: ['reset', 'verify_email', 'verify_phone'], required: true },
    tokenHash: { type: String, index: true }, // for links sent by email
    codeHash: String, // for 6-digit codes sent by SMS
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
    usedAt: Date,
  },
  { timestamps: true }
);

// MongoDB deletes expired tokens by itself
authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('AuthToken', authTokenSchema);
