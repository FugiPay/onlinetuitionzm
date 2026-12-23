import mongoose from 'mongoose';

// One row per person per tutorial session (sessionDate is YYYY-MM-DD in the school time zone)
const attendanceSchema = new mongoose.Schema(
  {
    tutorial: { type: mongoose.Schema.Types.ObjectId, ref: 'Tutorial', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['student', 'teacher'], required: true },
    sessionDate: { type: String, required: true },
    sessionStart: String, // HH:MM
    firstJoinedAt: Date,
    lastSeenAt: Date,
    minutes: { type: Number, default: 0 }, // approximate time in class, from heartbeats
  },
  { timestamps: true }
);
attendanceSchema.index({ tutorial: 1, user: 1, sessionDate: 1, sessionStart: 1 }, { unique: true });
attendanceSchema.index({ tutorial: 1, sessionDate: -1 });

export default mongoose.model('Attendance', attendanceSchema);
