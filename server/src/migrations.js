import Tutorial from './models/Tutorial.js';
import User from './models/User.js';

/**
 * v1.6: monthly pricing is the standard and the open-ended one-off price is gone.
 * Old one-off tutorials that have start and end dates become fixed-term courses;
 * the rest become monthly. Students who already paid a one-off keep their access.
 * Safe to run on every start.
 */
export async function migrateBilling() {
  const col = Tutorial.collection;
  const term = await col.updateMany(
    { billing: 'one_off', startDate: { $type: 'date' }, endDate: { $type: 'date' }, $expr: { $gt: ['$endDate', '$startDate'] } },
    { $set: { billing: 'term' } }
  );
  const monthly = await col.updateMany({ $or: [{ billing: 'one_off' }, { billing: { $exists: false } }] }, { $set: { billing: 'monthly' } });
  if (term.modifiedCount || monthly.modifiedCount) {
    console.log(`Pricing update: ${monthly.modifiedCount} tutorial(s) now monthly, ${term.modifiedCount} now fixed-term courses.`);
  }
}

/**
 * v1.26: teachers now send documents and are approved before paying the fee.
 * Teachers who signed up but never paid move to the application step. Nobody who paid pays again
 * (they are already pending_approval or active). Safe to run on every start.
 */
export async function migrateTeacherOrder() {
  const r = await User.updateMany({ role: 'teacher', teacherStatus: 'pending_payment' }, { $set: { teacherStatus: 'pending_approval' } });
  if (r.modifiedCount) console.log(`Teacher order update: ${r.modifiedCount} unpaid teacher(s) moved to the application step.`);
}
