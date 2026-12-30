import { Router } from 'express';
import User from '../models/User.js';
import Payment from '../models/Payment.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { listBanks, upsertSubaccount } from '../services/flutterwave.js';
import { config } from '../config.js';
import { publishWaiting } from '../services/teacherFee.js';
import { HttpError, normalizeMobile } from '../utils.js';

const router = Router();
router.use(requireAuth, requireRole('teacher'));

let bankCache = { at: 0, country: null, banks: [] };
const MOMO_PATTERN = /mobile|momo|money|wallet|mtn|airtel|zamtel|mpesa|m-pesa|tigo/i;

async function payoutOptions(country) {
  if (bankCache.country !== country || Date.now() - bankCache.at > 6 * 3600 * 1000) {
    bankCache = { at: Date.now(), country, banks: await listBanks(country) };
  }
  const fromFlw = bankCache.banks.filter((b) => MOMO_PATTERN.test(b.name));
  const mobileMoney = [...config.mobileMoneyProviders];
  for (const b of fromFlw) if (!mobileMoney.some((m) => m.code === b.code)) mobileMoney.push(b);
  const banks = bankCache.banks.filter((b) => !mobileMoney.some((m) => m.code === b.code));
  return { banks, mobileMoney };
}

router.get('/banks', async (req, res) => {
  const country = String(req.query.country || config.payoutCountry).toUpperCase();
  res.json({ country, ...(await payoutOptions(country)) });
});

router.get('/account', (req, res) => {
  res.json({ payout: req.user.payout?.subaccountId ? req.user.payout : null, commissionPercent: config.commissionPercent });
});

// Teacher sets or changes the bank account or mobile money wallet their earnings settle to
router.put('/account', async (req, res) => {
  const method = req.body.method === 'mobile_money' ? 'mobile_money' : 'bank';
  const bankCode = String(req.body.bankCode || '').trim();
  const country = String(req.body.country || config.payoutCountry).toUpperCase();
  if (!bankCode) throw new HttpError(400, method === 'bank' ? 'Choose your bank' : 'Choose your mobile money provider');

  let accountNumber;
  if (method === 'mobile_money') {
    accountNumber = normalizeMobile(req.body.accountNumber || '', country);
    if (!accountNumber) throw new HttpError(400, 'Enter a valid mobile money number, e.g. 0977 123 456');
  } else {
    accountNumber = String(req.body.accountNumber || '').replace(/\s/g, '');
    if (!/^[A-Za-z0-9]{6,34}$/.test(accountNumber)) throw new HttpError(400, 'Enter a valid account number');
  }

  const teacher = await User.findById(req.user._id);
  const phone = String(req.body.phone || teacher.phone || (method === 'mobile_money' ? accountNumber : '')).trim();
  if (!phone) throw new HttpError(400, 'Add a contact phone number');
  teacher.phone = phone;

  const { banks, mobileMoney } = await payoutOptions(country);
  const provider = (method === 'bank' ? banks : mobileMoney).find((b) => b.code === bankCode);
  if (!provider) throw new HttpError(400, 'Unknown provider for this country');

  const sub = await upsertSubaccount({
    existingId: teacher.payout?.flwSubaccountNumericId,
    country,
    bankCode,
    accountNumber,
    teacher,
  });
  teacher.payout = {
    method,
    country,
    bankCode,
    bankName: method === 'mobile_money' ? provider.name : sub.bankName || provider.name,
    accountNumber,
    accountLast4: accountNumber.slice(-4),
    accountName: sub.fullName,
    subaccountId: sub.subaccountId,
    flwSubaccountNumericId: sub.id,
    updatedAt: new Date(),
  };
  await teacher.save();
  await publishWaiting(teacher); // paid classes waiting for this account go live now (if the teacher is checked)
  const { accountNumber: _hidden, ...payout } = teacher.payout.toObject();
  res.json({ payout });
});

// What the teacher has earned from enrollments
router.get('/earnings', async (req, res) => {
  const payments = await Payment.find({ teacher: req.user._id, purpose: 'enrollment', status: 'successful' })
    .populate('tutorial', 'title')
    .populate('user', 'name')
    .sort({ paidAt: -1 })
    .limit(500);
  const totals = payments.reduce(
    (t, p) => ({ gross: t.gross + p.amount, teacher: t.teacher + (p.teacherAmount ?? 0), platform: t.platform + (p.platformAmount ?? 0) }),
    { gross: 0, teacher: 0, platform: 0 }
  );
  res.json({
    currency: config.currency,
    commissionPercent: config.commissionPercent,
    totals,
    payments: payments.map((p) => ({
      _id: p._id,
      paidAt: p.paidAt,
      tutorial: p.tutorial?.title,
      student: p.user?.name,
      amount: p.amount,
      teacherAmount: p.teacherAmount,
      platformAmount: p.platformAmount,
      settledTo: p.subaccountId ? 'payout account' : 'onlinetuitionzm (manual)',
    })),
  });
});

export default router;
