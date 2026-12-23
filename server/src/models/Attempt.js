import mongoose from 'mongoose';

const answerSchema = new mongoose.Schema(
  {
    choice: Number, // mcq
    text: { type: String, maxlength: 5000 }, // short / long
    points: Number, // awarded; null until a long answer is marked
    feedback: String,
  },
  { _id: false }
);

const attemptSchema = new mongoose.Schema(
  {
    test: { type: mongoose.Schema.Types.ObjectId, ref: 'Test', required: true },
    tutorial: { type: mongoose.Schema.Types.ObjectId, ref: 'Tutorial', required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    startedAt: { type: Date, default: Date.now },
    submittedAt: Date,
    late: Boolean,
    answers: [answerSchema],
    score: Number,
    maxScore: Number,
    needsMarking: { type: Boolean, default: false },
  },
  { timestamps: true }
);
attemptSchema.index({ test: 1, student: 1 }, { unique: true });
attemptSchema.index({ student: 1 });

export default mongoose.model('Attempt', attemptSchema);
