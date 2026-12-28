import Payment from '../models/Payment.js';
import Enrollment from '../models/Enrollment.js';
import Tutorial from '../models/Tutorial.js';
import User from '../models/User.js';
import { verifyTransaction } from './flutterwave.js';
import { config } from '../config.js';
import { addMonth } from './billing.js';
import { markFeeDueOnFirstStudent } from './teacherFee.js';

/**
 * Verifies a payment with Flutterwave and, if it really succeeded for the
 * expected amount and currency, grants what was paid for. Safe to call more
 * than once (redirect + webhook both call it).
 */
export async function confirmPayment({ txRef, transactionId }) {
  const payment = await Payment.findOne({ txRef });
  if (!payment) return { ok: false, reason: 'Unknown payment reference' };
  if (payment.status === 'successful') return { ok: true, payment };
  if (!transactionId) return { ok: false, payment, reason: 'Missing transaction id' };

  const tx = await verifyTransaction(transactionId, payment);
  const matches =
    tx.status === 'successful' &&
    tx.tx_ref === payment.txRef &&
    tx.currency === payment.currency &&
    Number(tx.amount) >= payment.amount;

  if (!matches) {
    if (tx.status === 'failed') {
      await Payment.updateOne({ _id: payment._id, status: 'pending' }, { status: 'failed', error: { message: `Flutterwave: ${tx.processor_response || 'payment failed'}`.slice(0, 500), at: new Date() } });
    }
    return { ok: false, payment, reason: `Payment not completed (${tx.status})` };
  }

  // Atomically flip pending -> successful so only one caller fulfils it.
  const updated = await Payment.findOneAndUpdate(
    { _id: payment._id, status: { $ne: 'successful' } },
    {
      status: 'successful',
      flwTransactionId: String(tx.id),
      flwRef: tx.flw_ref,
      paymentType: tx.payment_type,
      paidAt: new Date(),
    },
    { returnDocument: 'after' }
  );
  if (!updated) return { ok: true, payment: await Payment.findById(payment._id) };

  if (updated.purpose === 'teacher_onboarding') {
    // Since 1.26 the fee comes after approval, so paying it activates the account.
    // (A fee paid under the old order, before review, leaves the teacher in review.)
    // Since 1.28 the fee doesn't change what a teacher can do; it just settles what they owe
    await User.updateOne({ _id: updated.user }, { teacherFeePaidAt: new Date() });
    await User.updateOne({ _id: updated.user, teacherStatus: { $in: ['awaiting_fee'] } }, { teacherStatus: 'active' });
    await User.updateOne({ _id: updated.user, teacherStatus: 'pending_payment' }, { teacherStatus: 'pending_approval' });
  } else if (updated.purpose === 'enrollment') {
    const before = await Enrollment.findById(updated.enrollment);
    const wasActive = before?.status === 'active';
    const set = { status: 'active', payment: updated._id };
    if (!before?.activatedAt) set.activatedAt = new Date();
    if (updated.billing === 'monthly') {
      // Extend from whichever is later: the current paid-until date or now
      const now = new Date();
      const from = before?.paidUntil && before.paidUntil > now ? before.paidUntil : now;
      set.paidUntil = addMonth(from);
    } else if (updated.billing === 'term' && updated.periodEnd) {
      // Fixed-term course: access runs to the course's end date
      set.paidUntil = updated.periodEnd;
    }
    await Enrollment.updateOne({ _id: updated.enrollment }, set);
    // A teacher's first paying student makes their onboarding fee due
    if (updated.teacher && updated.amount > 0) await markFeeDueOnFirstStudent(updated.teacher).catch((e) => console.error('Fee due failed:', e.message));
    if (!wasActive && before) await Tutorial.updateOne({ _id: before.tutorial }, { $inc: { enrolledCount: 1 } });
  }
  return { ok: true, payment: updated };
}
