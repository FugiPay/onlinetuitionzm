import crypto from 'node:crypto';
import { config } from '../config.js';

async function flwRequest(path, options = {}) {
  const res = await fetch(`${config.flw.baseUrl}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${config.flw.secretKey}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.status !== 'success') {
    const err = new Error(body.message || `Flutterwave request failed (${res.status})`);
    err.status = res.status >= 400 && res.status < 500 ? 400 : 502;
    throw err;
  }
  return body.data;
}

export function newTxRef(prefix) {
  return `otzm-${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
}

/** Creates a Flutterwave Standard hosted checkout and returns its link. */
export async function createCheckout({ txRef, amount, currency, customer, title, description, meta, subaccountId, commissionPercent }) {
  const redirectUrl = `${config.clientUrl}/payment/complete`;
  if (config.paymentsMock) {
    const q = new URLSearchParams({ status: 'successful', tx_ref: txRef, transaction_id: `mock-${txRef}` });
    return `${redirectUrl}?${q}`;
  }
  const data = await flwRequest('/payments', {
    method: 'POST',
    body: JSON.stringify({
      tx_ref: txRef,
      amount,
      currency,
      redirect_url: redirectUrl,
      customer: { email: customer.email, name: customer.name, phonenumber: customer.phone },
      customizations: { title, description },
      meta,
      // Settle the teacher's share to their subaccount; we keep commissionPercent.
      ...(subaccountId && {
        subaccounts: [
          {
            id: subaccountId,
            transaction_charge_type: 'percentage',
            transaction_charge: commissionPercent / 100,
          },
        ],
      }),
    }),
  });
  return data.link;
}

/** Asks Flutterwave for the authoritative state of a transaction. */
export async function verifyTransaction(transactionId, payment) {
  if (config.paymentsMock) {
    return {
      id: transactionId,
      tx_ref: payment.txRef,
      status: 'successful',
      amount: payment.amount,
      currency: payment.currency,
      flw_ref: 'MOCK',
      payment_type: 'mock',
    };
  }
  return flwRequest(`/transactions/${encodeURIComponent(transactionId)}/verify`);
}

export function isValidWebhook(req) {
  const received = req.headers['verif-hash'];
  const expected = config.flw.webhookHash;
  if (!received || !expected) return false;
  const a = Buffer.from(String(received));
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Banks (and, where Flutterwave supports it, mobile money operators) for a country. */
export async function listBanks(country) {
  if (config.paymentsMock) {
    return [
      { code: 'MOCK01', name: 'Demo Bank' },
      { code: 'MOCK02', name: 'Demo Mobile Money' },
    ];
  }
  const data = await flwRequest(`/banks/${encodeURIComponent(country)}`);
  return data.map((b) => ({ code: b.code, name: b.name })).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Creates or updates the teacher's Flutterwave subaccount. Settlement goes to
 * this account on the merchant's settlement cycle. The split itself is set per
 * payment (see createCheckout), so the default split here is only a fallback.
 */
export async function upsertSubaccount({ existingId, country, bankCode, accountNumber, teacher }) {
  if (config.paymentsMock) {
    return { subaccountId: `RS_MOCK${accountNumber.slice(-4)}`, id: 1, bankName: 'Demo Bank', fullName: teacher.name };
  }
  const body = {
    account_bank: bankCode,
    account_number: accountNumber,
    business_name: teacher.name,
    business_email: teacher.email,
    business_mobile: teacher.phone,
    country,
    split_type: 'percentage',
    split_value: config.commissionPercent / 100,
  };
  const data = existingId
    ? await flwRequest(`/subaccounts/${existingId}`, { method: 'PUT', body: JSON.stringify(body) })
    : await flwRequest('/subaccounts', { method: 'POST', body: JSON.stringify(body) });
  return { subaccountId: data.subaccount_id, id: data.id, bankName: data.bank_name, fullName: data.full_name };
}

export async function refundTransaction(transactionId, amount, comments) {
  if (config.paymentsMock) return { id: `mock-refund-${transactionId}`, status: 'completed', amount_refunded: amount };
  return flwRequest(`/transactions/${encodeURIComponent(transactionId)}/refund`, {
    method: 'POST',
    body: JSON.stringify({ amount, comments }),
  });
}
