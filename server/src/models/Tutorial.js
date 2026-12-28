import mongoose from 'mongoose';

// A weekly recurring slot, e.g. { day: 2, startTime: '16:00', durationMins: 60 } = Tuesday 4pm
const slotSchema = new mongoose.Schema(
  {
    day: { type: Number, min: 0, max: 6, required: true }, // 0 = Sunday
    startTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/, required: true },
    durationMins: { type: Number, min: 15, max: 480, default: 60 },
  },
  { _id: false }
);

const videoSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  url: { type: String, required: true, trim: true },
});

const tutorialSchema = new mongoose.Schema(
  {
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true },
    gradeLevel: { type: String, required: true, trim: true },
    description: { type: String, trim: true, maxlength: 3000 },
    // 'monthly' (the standard): price is per month. 'term': price covers the whole course, from startDate to endDate.
    price: { type: Number, required: true, min: 0 },
    billing: { type: String, enum: ['monthly', 'term'], default: 'monthly' },
    currency: { type: String, required: true },
    capacity: { type: Number, min: 1, default: 30 },
    schedule: [slotSchema],
    startDate: Date,
    endDate: Date,
    // Only revealed to the teacher and enrolled students
    meetingLink: { type: String, trim: true },
    videos: [videoSchema],
    published: { type: Boolean, default: true },
    // The teacher wants it live, but they aren't checked yet: it goes live when an admin approves them
    readyToPublish: { type: Boolean, default: false },
    enrolledCount: { type: Number, default: 0 },
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

tutorialSchema.pre('validate', function () {
  if (this.billing !== 'term') return;
  if (!this.startDate || !this.endDate) this.invalidate('endDate', 'A fixed-term course needs a start date and an end date');
  else if (this.endDate <= this.startDate) this.invalidate('endDate', 'The end date must be after the start date');
});

tutorialSchema.index({ subject: 1, gradeLevel: 1 });
tutorialSchema.index({ title: 'text', description: 'text', subject: 'text' });

export default mongoose.model('Tutorial', tutorialSchema);
