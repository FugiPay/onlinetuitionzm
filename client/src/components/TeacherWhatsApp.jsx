import { useState } from 'react';
import { api } from '../api.js';

// Anthony's WhatsApp messages to teachers who signed up (1.31). Wording from operations/teacher-whatsapp-messages.md.
const SITE = 'https://onlinetuitionzm.web.app';
const CALL = 'give us a short call on 0572 253 599, or WhatsApp us on 0777 210 641 (Sunday to Friday, 09:00 to 18:00)';
const MESSAGES = {
  class: (n) => `Hello ${n}, this is Anthony from onlinetuitionzm. Thank you for joining us as a teacher. We want parents to see your class, so let's get it set up now. It takes a few minutes and there's nothing to pay to start.

Open this link, sign in, and choose your subject, grade, class times and price:
${SITE}/teach/new

After that, upload your NRC on the site and ${CALL}. Once we've done those checks, parents can see your class.

If you get stuck, reply here and I'll help you.`,
  nrc: (n) => `Hello ${n}, this is Anthony from onlinetuitionzm. Your class is saved, well done. Parents can't see it yet because we still need your NRC. Please sign in and upload it here:
${SITE}/dashboard

Then ${CALL}. Please don't send your NRC on WhatsApp, only on the site.`,
  call: (n) => `Hello ${n}, this is Anthony from onlinetuitionzm. Your class and NRC are in, so there's one step left: a short call of about 5 minutes. Please call 0572 253 599, or WhatsApp us on 0777 210 641 (Sunday to Friday, 09:00 to 18:00). Have your NRC with you.`,
};
const LABEL = { class: 'set up a class', nrc: 'upload NRC', call: 'call us' };

/** Zambian number in any format -> 260XXXXXXXXX for wa.me, or '' if it doesn't look like one */
export function waNumber(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = `260${d.slice(1)}`;
  else if (d.length === 9) d = `260${d}`;
  return /^260\d{9}$/.test(d) ? d : '';
}

/** Which message fits where the teacher is, or null when there's nothing to chase */
export function whatsappStep(t) {
  if (t.disabled || ['rejected', 'suspended'].includes(t.teacherStatus)) return null;
  if (!t.classCount) return 'class';
  if (!t.nrcSent && !t.teacherChecks?.nrc) return 'nrc';
  if (!t.teacherChecks?.call) return 'call';
  return null;
}

export default function TeacherWhatsApp({ t }) {
  const [sentAt, setSentAt] = useState(t.whatsappMessagedAt);
  const step = whatsappStep(t);
  const number = waNumber(t.phone);
  if (!step || !number) return null;
  const first = String(t.name || '').trim().split(/\s+/)[0] || 'there';
  const href = `https://wa.me/${number}?text=${encodeURIComponent(MESSAGES[step](first))}`;
  const mark = () => api(`/admin/teachers/${t._id}/whatsapp`, { method: 'POST', body: { step } }).then((r) => setSentAt(r.whatsappMessagedAt)).catch(() => {});
  return (
    <span className="wa-cell">
      <a className="btn btn-wa btn-sm" href={href} target="_blank" rel="noreferrer" onClick={mark} title={`Opens WhatsApp with the "${LABEL[step]}" message ready. You press send.`}>
        WhatsApp: {LABEL[step]}
      </a>
      {sentAt && <span className="muted small wa-when">messaged {new Date(sentAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>}
    </span>
  );
}
