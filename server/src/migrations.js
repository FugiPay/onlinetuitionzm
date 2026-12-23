import Tutorial from './models/Tutorial.js';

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
