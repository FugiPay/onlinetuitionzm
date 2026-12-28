import mongoose from 'mongoose';

export const AUDIENCES = ['visitors', 'student', 'parent', 'teacher'];
export const TONES = ['info', 'success', 'warning', 'urgent'];

// Site-wide banners that admins post (Admin → Announcements)
const announcementSchema = new mongoose.Schema(
  {
    message: { type: String, required: true, trim: true, maxlength: 280 },
    linkUrl: { type: String, trim: true }, // a page on the site (/tuitions) or a full https:// address
    linkLabel: { type: String, trim: true, maxlength: 40 },
    tone: { type: String, enum: TONES, default: 'info' },
    audience: { type: [{ type: String, enum: AUDIENCES }], default: [] }, // empty = everyone
    startsAt: Date,
    endsAt: Date,
    dismissible: { type: Boolean, default: true },
    active: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export default mongoose.model('Announcement', announcementSchema);
