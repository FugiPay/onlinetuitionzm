import { requireVerifiedEmail } from '../services/verification.js';
import { Router } from 'express';
import Payment from '../models/Payment.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { createCheckout, isValidWebhook, newTxRef } from '../services/flutterwave.js';
import { confirmPayment } from '../services/fulfillment.js';
import { config } from '../config.js';
import { HttpError } from '../utils.js';
import { feeSettled } from '../services/teacherFee.js';

const router = Router();

// Teacher pays the one-off onboarding fee
router.post('/teacher-onboarding', requireAuth, requireRole('teacher'), async (req, res) => {
  if (feeSettled(req.user)) throw new HttpError(409, req.user.teacherFeeWaivedAt ? "You don't need to pay the onboarding fee" : 'Your onboarding fee is already paid');
  if (req.user.teacherStatus !== 'active' && !req.user.teacherFeeDueAt) throw new HttpError(409, 'Nothing to pay yet. The onboarding fee is due once your first student pays.');
  if (['rejected', 'suspended'].includes(req.user.teacherStatus)) throw new HttpError(409, 'Please contact us about your account');
  requireVerifiedEmail(req.user);
  const payment = await Payment.create({
    user: req.user._id,
    purpose: 'teacher_onboarding',
    amount: config.teacherOnboardingFee,
    currency: config.currency,
    txRef: newTxRef('tch'),
  });
  let link;
  try {
    link = await createCheckout({
      txRef: payment.txRef,
      amount: payment.amount,
      currency: payment.currency,
      customer: req.user,
      title: 'onlinetuitionzm teacher onboarding',
      description: 'One-off fee to start hosting tuitions',
      meta: { purpose: 'teacher_onboarding' },
    });
  } catch (err) {
    // Keep Flutterwave's reason on the record so an admin can see why it failed
    await Payment.updateOne({ _id: payment._id }, { status: 'failed', error: { message: String(err.message || err).slice(0, 500), at: new Date() } });
    console.error('Checkout failed:', err.message);
    throw new HttpError(502, "We couldn't open the payment page just now. Please try again in a few minutes, or message us if it keeps happening.");
  }
  res.json({ checkoutUrl: link });
});

// Called by the frontend after Flutterwave redirects back
router.post('/confirm', requireAuth, async (req, res) => {
  const { tx_ref: txRef, transaction_id: transactionId } = req.body;
  const payment = await Payment.findOne({ txRef, user: req.user._id });
  if (!payment) throw new HttpError(404, 'Payment not found');
  const result = await confirmPayment({ txRef, transactionId });
  res.json({
    ok: result.ok,
    reason: result.reason,
    purpose: payment.purpose,
    tutorialId: payment.tutorial,
  });
});

// Flutterwave webhook (set the URL and secret hash in the Flutterwave dashboard)
router.post('/webhook', async (req, res) => {
  if (!isValidWebhook(req)) return res.status(401).end();
  const { event, data } = req.body || {};
  if (event === 'charge.completed' && data?.tx_ref && data?.id) {
    try {
      await confirmPayment({ txRef: data.tx_ref, transactionId: data.id });
    } catch (err) {
      console.error('Webhook fulfilment failed', err);
      return res.status(500).end(); // Flutterwave retries on non-200
    }
  }
  res.status(200).end();
});

export default router;
