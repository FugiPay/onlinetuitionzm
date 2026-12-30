import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, money } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useApi } from '../useApi.js';

/** Opens (or starts) the conversation with the onlinetuitionzm team */
export function ContactTeamButton({ className = 'btn btn-outline btn-sm', children = 'Message us' }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className={className} disabled={busy} onClick={async () => {
      setBusy(true);
      try { const r = await api('/messages/conversations', { method: 'POST', body: { support: true } }); navigate(`/messages/${r.conversationId}`); }
      catch { navigate('/messages'); }
    }}>{busy ? 'Opening…' : children}</button>
  );
}

export function PayFeeButton({ className = 'btn btn-sun btn-sm', children }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <>
      <button type="button" className={className} disabled={busy} onClick={async () => {
        setBusy(true); setErr('');
        try { const { checkoutUrl } = await api('/payments/teacher-onboarding', { method: 'POST' }); window.location.assign(checkoutUrl); }
        catch (e) { setErr(e.message); setBusy(false); }
      }}>{busy ? 'Opening checkout…' : children || 'Pay onboarding fee'}</button>
      {err && <span className="alert small">{err}</span>}
    </>
  );
}

export function ResendEmailButton() {
  const [state, setState] = useState('');
  if (state === 'sent') return <span className="ok small">Sent! Check your inbox and spam folder.</span>;
  return (
    <button type="button" className="btn btn-sun btn-sm" disabled={state === 'sending'} onClick={async () => {
      setState('sending');
      try { await api('/auth/verify-email/resend', { method: 'POST' }); setState('sent'); } catch (e) { setState(e.message); }
    }}>{state === 'sending' ? 'Sending…' : 'Send the email again'}</button>
  );
}

export const isChecked = (u) => u.teacherStatus === 'active' && Boolean(u.teacherChecks?.nrc && u.teacherChecks?.call);
const fmtDate = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });

/** Works out the teacher's single next step (or null when there's nothing to do) */
export function useTeacherStep() {
  const { user, checks } = useAuth();
  const isTeacher = user.role === 'teacher';
  const open = isTeacher && !['rejected', 'suspended'].includes(user.teacherStatus);
  const docs = useApi(open ? '/teacher-docs/mine' : null).data;
  const mine = useApi(open ? '/tutorials/mine' : null).data;
  const fees = useApi(isTeacher ? '/fees' : null).data;
  if (!isTeacher) return null;
  const s = user.teacherStatus;
  const fee = fees ? money(fees.teacherOnboardingFee, fees.currency) : 'the fee';
  if (s === 'rejected') return { tone: 'muted', text: <>Your application wasn't approved. {user.teacherReviewNote}</>, action: <ContactTeamButton>Ask us about it</ContactTeamButton> };
  if (s === 'suspended') return { tone: 'muted', text: 'Your teacher account is suspended.', action: <ContactTeamButton /> };
  if (!docs || !mine) return null;
  const emailPending = checks.email && user.verificationRequired && !user.emailVerifiedAt;
  const hasNrc = docs.documents.some((d) => d.kind === 'nrc');
  const hasClass = mine.tutorials.length > 0;
  const c = user.teacherChecks || {};
  const feeSettled = user.teacherFeePaidAt || user.teacherFeeWaivedAt;
  // Families see a teacher only once they're approved and the team has ticked NRC seen and call done
  if (!isChecked(user)) {
    if (!hasClass) return { step: 'Step 1 of 4', text: 'Set up your first class. It takes about 2 minutes and there is nothing to pay.', action: <Link className="btn btn-sun btn-sm" to="/teach/new">Set up a class</Link> };
    if (emailPending) return { step: 'Step 2 of 4', text: <>Confirm your email. We sent a link to <b>{user.email}</b> (check spam too).</>, action: <ResendEmailButton /> };
    if (!hasNrc) return { step: 'Step 3 of 4', text: 'Upload your NRC so families can see your class.', action: <Link className="btn btn-sun btn-sm" to="/dashboard">Upload NRC</Link> };
    if (!c.call) return { step: 'Step 4 of 4', text: <>Last step: give us a short call (about 5 minutes, have your NRC at hand). Your class goes live straight after.</>, action: <CallUs compact /> };
    return { step: 'Almost there', tone: 'wait', text: 'Thanks for calling! We are finishing your check, and your class goes live as soon as we approve you.', action: <ContactTeamButton>Questions? Message us</ContactTeamButton> };
  }
  // Checked and live
  if (user.teacherFeeDueAt && !feeSettled) {
    const pause = fees?.feeGraceDays ? new Date(new Date(user.teacherFeeDueAt).getTime() + fees.feeGraceDays * 86400000) : null;
    const overdue = pause && pause < new Date();
    return {
      tone: overdue ? 'alert' : '',
      text: overdue
        ? <>Your classes aren't taking new students until the {fee} onboarding fee is paid. Your current students keep their classes.</>
        : <>Your first student has paid. The one-off onboarding fee of {fee} is now due{pause ? <> (by {fmtDate(pause)}, or your classes stop taking new students)</> : ''}.</>,
      action: <PayFeeButton>Pay {fee}</PayFeeButton>,
    };
  }
  if (!user.payout?.subaccountId) return { text: 'Add your mobile money or bank account so student payments reach you.', action: <Link className="btn btn-sun btn-sm" to="/dashboard/payouts">Add payout account</Link> };
  if (!hasClass) return { text: 'Create your first tuition so students can find you and join.', action: <Link className="btn btn-sun btn-sm" to="/teach/new">Create a tuition</Link> };
  if (mine.tutorials.every((t) => !t.published)) return { text: 'Your tuitions are hidden. Publish one so families can find it.', action: <Link className="btn btn-sun btn-sm" to={`/teach/${mine.tutorials[0]._id}`}>Publish a tuition</Link> };
  return null;
}

/** One bar with the next step and a button, shown on every tab of My space */
export default function NextStep() {
  const step = useTeacherStep();
  if (!step) return null;
  return (
    <div className={`next-step ${step.tone || ''}`}>
      <div className="grow">
        {step.step && <span className="next-step-label">{step.step}</span>}
        <span>{step.text}</span>
      </div>
      <div className="next-step-action">{step.action}</div>
    </div>
  );
}

const telHref = (p) => `tel:${String(p).replace(/[^\d+]/g, '').replace(/^0/, '+260')}`;
const waHref = (p) => `https://wa.me/${String(p).replace(/\D/g, '').replace(/^0/, '260')}`;

/** Tap-to-call for the teacher check call (WhatsApp and hours only appear when set on the server) */
export function CallUs({ compact = false }) {
  const contact = useApi('/contact').data;
  if (!contact) return null;
  return (
    <div className={`call-us ${compact ? 'compact' : ''}`}>
      <div className="call-us-actions">
        <a className="btn btn-sun btn-sm" href={telHref(contact.phone)}>📞 Call {contact.phone}</a>
        {contact.whatsapp && <a className="btn btn-outline btn-sm" href={waHref(contact.whatsapp)} target="_blank" rel="noreferrer">WhatsApp us</a>}
      </div>
      {!compact && (
        <p className="small muted">
          Call when you're ready{contact.callHours ? ` (${contact.callHours})` : ''}. It takes about 5 minutes: we check your NRC against your details and ask a little about your teaching. Please have your NRC at hand.
        </p>
      )}
    </div>
  );
}
