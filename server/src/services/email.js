import { config } from '../config.js';

/** Sends one email. With EMAIL_PROVIDER=log (the default without a Resend key) it is printed to the server log instead. */
export async function sendEmail({ to, subject, text, html }) {
  const { email } = config;
  if (email.provider === 'log') {
    console.log(`[email:log] to ${to}: ${subject}\n${text}`);
    return { ok: true, logged: true };
  }
  if (email.provider === 'resend') {
    const res = await fetch(`${email.resendUrl}/emails`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${email.resendApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: email.from, to: [to], reply_to: email.replyTo, subject, text, html }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body?.message || `Email failed (${res.status})`);
    return { ok: true, id: body.id };
  }
  throw new Error(`Unknown EMAIL_PROVIDER ${email.provider}`);
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** A plain, friendly email with one button. */
export function simpleEmail({ name, intro, steps = [], buttonText, url, outro }) {
  const stepText = steps.length ? `\n\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}` : '';
  const text = `Hi ${name},\n\n${intro}${stepText}\n\n${url}\n\n${outro}\n\nonlinetuitionzm, a FugiPay Technology Limited service`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#16302b">
<h2 style="font-family:Georgia,serif">onlinetuition<span style="color:#1f7a5c">zm</span></h2>
<p>Hi ${esc(name)},</p><p>${esc(intro)}</p>${steps.length ? `<ol style="padding-left:20px;line-height:1.6">${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
<p><a href="${esc(url)}" style="display:inline-block;background:#1f7a5c;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">${esc(buttonText)}</a></p>
<p style="font-size:13px;color:#4b5d58">Or paste this link into your browser:<br>${esc(url)}</p>
<p style="font-size:13px;color:#4b5d58">${esc(outro)}</p>
<p style="font-size:12px;color:#4b5d58">onlinetuitionzm, a FugiPay Technology Limited service</p></div>`;
  return { text, html };
}
