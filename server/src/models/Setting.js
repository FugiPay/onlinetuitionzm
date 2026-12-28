import mongoose from 'mongoose';

// Small site-wide switches an admin can change (e.g. operator access on or off)
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    value: mongoose.Schema.Types.Mixed,
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

const Setting = mongoose.model('Setting', settingSchema);
export default Setting;

export async function getSetting(key, fallback = null) {
  const s = await Setting.findOne({ key }).lean();
  return s ? s.value : fallback;
}
export async function setSetting(key, value, by) {
  await Setting.updateOne({ key }, { value, by }, { upsert: true });
}
