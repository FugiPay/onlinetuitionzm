import mongoose from 'mongoose';

// What admins changed, and when: shown under Admin → Activity log
const adminLogSchema = new mongoose.Schema(
  {
    admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // empty when the operator access did it
    actor: String, // 'Operator' for actions through the operator access
    action: { type: String, required: true }, // e.g. 'user.suspend', 'teacher.approve'
    targetType: String, // 'user' | 'tuition' | 'payment' | 'announcement' | ...
    targetId: mongoose.Schema.Types.ObjectId,
    summary: String, // plain sentence for the log
  },
  { timestamps: true }
);
adminLogSchema.index({ createdAt: -1 });

export default mongoose.model('AdminLog', adminLogSchema);
