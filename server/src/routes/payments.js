import { requireVerifiedEmail } from '../services/verification.js';
import { Router } from 'express';
import Payment from '../models/Payment.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { createCheckout, isValidWebhook, newTxRef } from '../services/flutterwave.js';
import { confirmPayment } from '../services/fulfillment.js';
import { config } from '../config.js';
import { HttpError } from '../utils.js';

const router = Router();

// Teacher pays the one-off onboarding fee
router.post('/teacher-onboarding', requireAuth, requireRole('teacher'), async (req, res) => {
  if (req.user.teacherStatus !== 'pending_payment') throw new HttpError(409, 'Your onboarding fee is already paid');
  requireVerifiedEmail(req.user);
  const payment = await Payment.create({
    user: req.user._id,
    purpose: 'teacher_onboarding',
    amount: config.teacherOnboardingFee,
    currency: config.currency,
    txRef: newTxRef('tch'),
  });
  const link = await createCheckout({
    txRef: payment.txRef,
    amount: payment.amount,
    currency: payment.currency,
    customer: req.user,
    title: 'onlinetuitionzm teacher onboarding',
    description: 'One-off fee to start hosting tutorials',
    meta: { purpose: 'teacher_onboarding' },
  });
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
