import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema(
  {
    tutorial: { type: mongoose.Schema.Types.ObjectId, ref: 'Tutorial', required: true, index: true },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, min: 1, max: 5, required: true },
    comment: { type: String, trim: true, maxlength: 1500 },
    reply: { text: { type: String, trim: true, maxlength: 1500 }, at: Date },
    hidden: { type: Boolean, default: false }, // admins can hide abusive reviews
  },
  { timestamps: true }
);
reviewSchema.index({ tutorial: 1, student: 1 }, { unique: true });

export default mongoose.model('Review', reviewSchema);
