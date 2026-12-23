import mongoose from 'mongoose';

const questionSchema = new mongoose.Schema({
  type: { type: String, enum: ['mcq', 'short', 'long'], required: true },
  text: { type: String, required: true, trim: true, maxlength: 2000 },
  options: [{ type: String, trim: true }], // mcq
  correctIndex: Number, // mcq
  acceptedAnswers: [{ type: String, trim: true }], // short: any of these (case-insensitive) is right
  points: { type: Number, min: 0, default: 1 },
});

const testSchema = new mongoose.Schema(
  {
    tutorial: { type: mongoose.Schema.Types.ObjectId, ref: 'Tutorial', required: true, index: true },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true },
    kind: { type: String, enum: ['quiz', 'exam'], default: 'quiz' }, // exams are listed in Exam-Hub
    instructions: { type: String, trim: true, maxlength: 3000 },
    timeLimitMins: { type: Number, min: 1, max: 600 },
    opensAt: Date,
    closesAt: Date,
    showAnswersAfterSubmit: { type: Boolean, default: true },
    published: { type: Boolean, default: false },
    questions: { type: [questionSchema], validate: [(q) => q.length > 0, 'Add at least one question'] },
  },
  { timestamps: true }
);

testSchema.virtual('maxScore').get(function maxScore() {
  return this.questions.reduce((n, q) => n + q.points, 0);
});

export default mongoose.model('Test', testSchema);
