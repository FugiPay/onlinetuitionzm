import mongoose from 'mongoose';

// kind:
//  direct  - two people linked by a class (teacher with a student or a parent). If a student is in it,
//            their linked parents can read it too.
//  class   - a teacher's notice board for one tuition; only the teacher posts, enrolled students and their parents read.
//  support - someone and the onlinetuitionzm team (every admin can read and reply).
const conversationSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: ['direct', 'class', 'support'], required: true },
    participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    pairKey: { type: String, index: { unique: true, sparse: true } }, // direct: sorted ids, so each pair has one conversation
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }, // the student in a direct conversation, for parent oversight
    tutorial: { type: mongoose.Schema.Types.ObjectId, ref: 'Tutorial', index: true }, // class board (and where a direct chat started)
    lastMessageAt: Date,
    lastSender: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    lastText: String,
    reads: [{ user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, at: Date, _id: false }],
    emailed: [{ user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, at: Date, _id: false }], // last new-message email per person
  },
  { timestamps: true }
);
conversationSchema.index({ participants: 1, lastMessageAt: -1 });

export default mongoose.model('Conversation', conversationSchema);
