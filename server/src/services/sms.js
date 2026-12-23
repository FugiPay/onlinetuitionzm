import { config } from '../config.js';

/** Sends one SMS. `to` is in international format without '+', e.g. 260977123456. */
export async function sendSms(to, message) {
  const { sms } = config;
  if (sms.provider === 'log') {
    console.log(`[sms:log] to +${to}: ${message}`);
    return { ok: true };
  }
  if (sms.provider === 'africastalking') {
    const sandbox = sms.atUsername === 'sandbox';
    const url = `https://api.${sandbox ? 'sandbox.' : ''}africastalking.com/version1/messaging`;
    const form = new URLSearchParams({ username: sms.atUsername, to: `+${to}`, message });
    if (sms.atSenderId) form.set('from', sms.atSenderId);
    const res = await fetch(url, {
      method: 'POST',
      headers: { apiKey: sms.atApiKey, Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
    });
    const body = await res.json().catch(() => ({}));
    const recipient = body?.SMSMessageData?.Recipients?.[0];
    if (!res.ok || !recipient || !['Success', 'Sent'].includes(recipient.status)) {
      throw new Error(recipient?.status || body?.SMSMessageData?.Message || `SMS failed (${res.status})`);
    }
    return { ok: true, id: recipient.messageId };
  }
  throw new Error(`Unknown SMS_PROVIDER ${sms.provider}`);
}
