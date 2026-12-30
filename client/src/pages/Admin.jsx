import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { useApi } from '../useApi.js';
import { api, BASE, money, priceLabel } from '../api.js';
import BarChart from '../components/BarChart.jsx';
import TeacherWhatsApp from '../components/TeacherWhatsApp.jsx';
import { AnnouncementLine } from '../components/AnnouncementBar.jsx';

export default function Admin() {
  const { user } = useAuth();
  if (user.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return (
    <div className="page container">
      <p className="eyebrow">Admin</p>
      <h1>onlinetuitionzm control room</h1>
      <nav className="tabs">
        <NavLink end to="/admin">Overview</NavLink>
        <NavLink to="/admin/teachers">Teachers</NavLink>
        <NavLink to="/admin/users">Users</NavLink>
        <NavLink to="/admin/tuitions">Tuitions</NavLink>
        <NavLink to="/admin/payments">Payments &amp; refunds</NavLink>
        <NavLink to="/admin/reviews">Reviews</NavLink>
        <NavLink to="/admin/announcements">Announcements</NavLink>
        <NavLink to="/admin/safety">Message safety</NavLink>
        <NavLink to="/admin/log">Activity log</NavLink>
      </nav>
      <Routes>
        <Route index element={<Overview />} />
        <Route path="teachers" element={<Teachers />} />
        <Route path="users" element={<Users />} />
        <Route path="tuitions" element={<AdminTutorials />} />
        <Route path="tutorials" element={<Navigate replace to="/admin/tuitions" />} />
        <Route path="payments" element={<Payments />} />
        <Route path="reviews" element={<AdminReviews />} />
        <Route path="announcements" element={<Announcements />} />
        <Route path="safety" element={<MessageSafety />} />
        <Route path="log" element={<ActivityLog />} />
      </Routes>
    </div>
  );
}

const fmt = (n, c) => money(n, c, { zeroIsFree: false });
const when = (d) => new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Downloads a CSV from the API (it needs the sign-in token, so a plain link won't do). */
async function download(path, name) {
  const res = await fetch(BASE + path, { headers: { Authorization: `Bearer ${localStorage.getItem('otzm_token')}` } });
  if (!res.ok) throw new Error(`Download failed (error ${res.status})`);
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** Opens (or starts) the team's conversation with this person. */
function MessageButton({ user, className = 'btn btn-ghost btn-sm' }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className={className} disabled={busy} onClick={async () => {
      setBusy(true);
      try { const r = await api('/messages/conversations', { method: 'POST', body: { to: user._id } }); navigate(`/messages/${r.conversationId}`); }
      catch (e) { window.alert(e.message); setBusy(false); }
    }}>{busy ? 'Opening…' : 'Message'}</button>
  );
}

function CsvButton({ path, name, children }) {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="btn btn-outline btn-sm" disabled={busy}
      onClick={async () => { setBusy(true); try { await download(path, name); } catch (e) { window.alert(e.message); } finally { setBusy(false); } }}>
      {busy ? 'Preparing…' : children}
    </button>
  );
}

function Overview() {
  const { data } = useApi('/admin/stats');
  if (!data) return <p className="muted">Loading…</p>;
  const c = data.currency;
  return (
    <>
      <NeedsYou />
      <div className="stats stats-4">
        <div className="stat good"><span>onlinetuitionzm earnings</span><b>{fmt(data.platformEarnings, c)}</b></div>
        <div className="stat"><span>Commission ({data.commissionPercent}%)</span><b>{fmt(data.enrollmentRevenue.commission, c)}</b></div>
        <div className="stat"><span>Onboarding fees ({data.onboardingRevenue.count})</span><b>{fmt(data.onboardingRevenue.gross, c)}</b></div>
        <div className="stat"><span>Paid to teachers</span><b>{fmt(data.enrollmentRevenue.teachers, c)}</b></div>
      </div>
      <div className="stats stats-4">
        <div className="stat"><span>Students</span><b>{data.users.student || 0}</b></div>
        <div className="stat"><span>Teachers</span><b>{data.users.teacher || 0}</b></div>
        <div className="stat"><span>Live tuitions</span><b>{data.publishedTutorials}</b></div>
        <div className="stat"><span>Active enrollments</span><b>{data.activeEnrollments}</b></div>
      </div>
      <p className="muted small">Student payments total {fmt(data.enrollmentRevenue.gross, c)} across {data.enrollmentRevenue.count} enrollments. Flutterwave's processing fees are not included.</p>
      <Analytics />
      <OperatorSwitch />
    </>
  );
}

const ago = (d) => {
  if (!d) return '';
  const days = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  return days < 1 ? 'today' : days === 1 ? '1 day ago' : `${days} days ago`;
};

/** Everything waiting for an admin, each with a link to where it's done */
function NeedsYou() {
  const { data } = useApi('/admin/needs-you');
  if (!data) return null;
  const items = [
    ...data.teachersReady.map((t) => ({ key: `t${t._id}`, text: <><b>{t.name}</b> sent their NRC{t.classesWaiting ? <>, with <b>{t.classesWaiting} class{t.classesWaiting > 1 ? 'es' : ''} waiting</b> to go live</> : ''}. Check it and call them</>, when: t.since, to: '/admin/teachers?status=pending_approval', action: 'Review' })),
    ...(data.feesOverdue || []).map((t) => ({ key: `f${t._id}`, text: <><b>{t.name}</b>'s onboarding fee is overdue, so their classes aren't taking new students</>, when: t.dueSince, to: '/admin/teachers?status=active', action: 'View' })),
    ...data.unansweredSupport.map((c) => ({ key: `c${c._id}`, text: <><b>{c.name}</b>{c.role ? ` (${c.role})` : ''} is waiting for a reply</>, when: c.lastMessageAt, to: `/messages/${c._id}`, action: 'Reply' })),
    ...(data.openFlags ? [{ key: 'flags', text: <><b>{data.openFlags} message{data.openFlags > 1 ? 's' : ''}</b> flagged or reported</>, to: '/admin/safety', action: 'Check' }] : []),
    ...(data.refundsProcessing.length ? [{ key: 'refunds', text: <><b>{data.refundsProcessing.length} refund{data.refundsProcessing.length > 1 ? 's' : ''}</b> still processing at Flutterwave</>, to: '/admin/payments', action: 'View' }] : []),
  ];
  return (
    <div className="card needs-you">
      <h3 className="mt0">Needs you {items.length ? <span className="count-badge">{items.length}</span> : null}</h3>
      {!items.length && <p className="muted small">Nothing waiting. 🎉</p>}
      {items.map((i) => (
        <div key={i.key} className="needs-row">
          <span className="grow">{i.text}{i.when && <span className="muted small"> · {ago(i.when)}</span>}</span>
          <Link className="btn btn-outline btn-sm" to={i.to}>{i.action}</Link>
        </div>
      ))}
      {data.teachersWaitingForDocuments > 0 && <p className="muted small">{data.teachersWaitingForDocuments} teacher{data.teachersWaitingForDocuments > 1 ? 's have' : ' has'} a class ready but no NRC uploaded yet.</p>}
    </div>
  );
}

/** On/off for the operator access (the assistant that sends the daily reminders) */
function OperatorSwitch() {
  const { data, reload } = useApi('/admin/operator');
  const [err, setErr] = useState('');
  if (!data) return null;
  async function toggle() {
    const next = !data.enabled;
    if (next && !window.confirm('Turn operator access on? It can read sign-up stages (first names only) and send the fixed reminder emails to teachers. It cannot approve, reject, refund or change anything.')) return;
    setErr('');
    try { await api('/admin/operator', { method: 'PUT', body: { enabled: next } }); reload(); } catch (e) { setErr(e.message); }
  }
  return (
    <div className="card operator-card">
      <h3 className="mt0">Operator access {data.enabled ? <span className="status st-active">On</span> : <span className="status">Off</span>}</h3>
      <p className="small muted">Lets the assistant that runs daily follow-ups see sign-up stages (first names, no contact details, documents or messages) and send the fixed reminder emails to teachers. It can't approve, reject, refund, suspend, delete or edit anything. Every reminder it sends shows in the Activity log as "Operator".</p>
      {!data.keySet && <p className="small warn-text">OPERATOR_KEY isn't set on Render yet, so it can't be turned on.</p>}
      {data.lastUsedAt && <p className="small muted">Last used {new Date(data.lastUsedAt).toLocaleString()}</p>}
      <button className={`btn btn-sm ${data.enabled ? 'btn-ghost' : 'btn-primary'}`} disabled={!data.keySet && !data.enabled} onClick={toggle}>{data.enabled ? 'Turn off' : 'Turn on'}</button>
      {err && <p className="alert">{err}</p>}
    </div>
  );
}

const TEACHER_FUNNEL = [['pending_approval', 'Signed up, not checked yet'], ['active', 'Checked and live'], ['rejected', 'Rejected'], ['suspended', 'Suspended']];

function Analytics() {
  const [days, setDays] = useState(30);
  const { data } = useApi(`/admin/analytics?days=${days}`);
  return (
    <section className="analytics">
      <div className="section-head">
        <h2 className="mt0">Trends</h2>
        <div className="pill-filter">
          {[7, 30, 90, 365].map((d) => <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>{d === 365 ? '12 months' : `${d} days`}</button>)}
        </div>
      </div>
      {!data ? <p className="muted">Loading…</p> : (
        <>
          <div className="stats stats-4">
            <div className="stat"><span>New accounts</span><b>{data.totals.signups}</b></div>
            <div className="stat"><span>Payments received</span><b>{fmt(data.totals.revenue, data.currency)}</b></div>
            <div className="stat"><span>New enrollments</span><b>{data.totals.newEnrollments}</b></div>
            <div className="stat"><span>Tests taken · class visits</span><b>{data.totals.attempts} · {data.totals.attendance}</b></div>
          </div>
          <div className="chart-grid-2">
            <BarChart label="New accounts per day" rows={data.series} value={(r) => r.signups}
              tip={(r) => `${r.signups} new: ${r.student} student${r.student === 1 ? '' : 's'}, ${r.parent} parent${r.parent === 1 ? '' : 's'}, ${r.teacher} teacher${r.teacher === 1 ? '' : 's'}`} />
            <BarChart label="Payments received per day" rows={data.series} value={(r) => r.revenue} format={(v) => fmt(v, data.currency)}
              tip={(r) => `${fmt(r.revenue, data.currency)} from ${r.payments} payment${r.payments === 1 ? '' : 's'} · onlinetuitionzm keeps ${fmt(r.earnings, data.currency)}`} />
          </div>
          <div className="chart-grid-2">
            <div className="card">
              <h3 className="mt0">Teacher sign-ups</h3>
              <ul className="funnel">
                {TEACHER_FUNNEL.map(([k, l]) => {
                  const n = data.teacherStatus[k] || 0;
                  const total = Object.values(data.teacherStatus).reduce((a, b) => a + b, 0) || 1;
                  return <li key={k}><span>{l}</span><span className="funnel-bar"><i style={{ width: `${(n / total) * 100}%` }} /></span><b>{n}</b></li>;
                })}
              </ul>
              {data.totals.unconfirmed > 0 && <p className="hint">{data.totals.unconfirmed} account{data.totals.unconfirmed === 1 ? ' has' : 's have'} not confirmed their email yet. <Link to="/admin/users?status=unconfirmed">See them</Link></p>}
            </div>
            <div className="card">
              <h3 className="mt0">Most joined tuitions</h3>
              {!data.topTuitions.length ? <p className="muted">No live tuitions yet.</p> : (
                <ol className="top-list">
                  {data.topTuitions.map((t) => <li key={t._id}><Link to={`/tuitions/${t._id}`}>{t.title}</Link> <span className="muted small">{t.teacher?.name} · {t.enrolledCount}/{t.capacity} students</span></li>)}
                </ol>
              )}
              {data.subjects.length > 0 && <p className="muted small">By subject: {data.subjects.map((s) => `${s.subject} (${s.students} student${s.students === 1 ? '' : 's'}, ${s.tuitions} tuition${s.tuitions === 1 ? '' : 's'})`).join(' · ')}</p>}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

const STATUS_LABEL = {
  pending_approval: 'Not checked yet', awaiting_fee: 'Approved', active: 'Checked, live', rejected: 'Rejected', suspended: 'Suspended', pending_payment: 'Not checked yet',
};

/** A small "More" menu for actions that are needed rarely. Closes after a choice or a click elsewhere. */
function MoreMenu({ children, label = 'More' }) {
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => { if (ref.current?.open && !ref.current.contains(e.target)) ref.current.open = false; };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);
  return (
    <details className="more-menu" ref={ref}>
      <summary className="btn btn-ghost btn-sm">{label} ▾</summary>
      <div className="more-list" onClick={() => { if (ref.current) ref.current.open = false; }}>{children}</div>
    </details>
  );
}

/** What the admin should do next for this teacher, in plain words */
function teacherNext(t) {
  const emailPending = !t.emailVerifiedAt && t.verificationRequired;
  const ch = t.teacherChecks || {};
  switch (t.teacherStatus) {
    case 'pending_approval':
    case 'pending_payment':
    case 'awaiting_fee':
      if (emailPending) return ['wait', 'Waiting for them to confirm their email'];
      return ['review', 'Open their documents. Once their NRC is in, tick it, call them, then approve to make their class live'];
    case 'active':
      if (!(ch.nrc && ch.call)) return ['review', 'Approved before checks began: check their NRC and call them'];
      if (feeDueNow(t)) return ['wait', `Fee due since ${new Date(t.teacherFeeDueAt).toLocaleDateString()}`];
      if (!t.payout?.subaccountId) return ['wait', 'Live. Payout account not added yet'];
      return ['done', ch.qualification ? 'Live' : 'Live. Qualification or proof of experience still to come'];
    case 'rejected': return ['done', 'Not approved'];
    case 'suspended': return ['done', 'Suspended'];
    default: return ['done', ''];
  }
}
const feeDueNow = (t) => t.teacherFeeDueAt && !t.teacherFeePaidAt && !t.teacherFeeWaivedAt;

function TeacherRow({ t, reviewOpen, onReview, onReject, onApprove, onSuspend, onWaive, onConfirmEmail, onResendConfirmation, onApprovalEmail, onCallDone }) {
  const [kind, nextText] = teacherNext(t);
  const emailPending = !t.emailVerifiedAt && t.verificationRequired;
  const applying = ['pending_approval', 'pending_payment', 'awaiting_fee'].includes(t.teacherStatus);
  const approved = t.teacherStatus === 'active';
  const feeOpen = !t.teacherFeePaidAt && !t.teacherFeeWaivedAt;
  const reviewBtn = (
    <button className={`btn btn-sm ${kind === 'review' && !reviewOpen ? 'btn-primary' : 'btn-outline'}`} onClick={onReview}>
      {reviewOpen ? 'Close review' : 'Review documents'}
    </button>
  );
  return (
    <div className="trow">
      <div className="trow-head">
        <div className="trow-name">
          <b>{t.name}</b> <span className={`status st-${t.teacherStatus}`}>{STATUS_LABEL[t.teacherStatus]}</span>
          <div className={`trow-next next-${kind}`}>{nextText}</div>
        </div>
        <div className="trow-actions">
          {emailPending && applying && <button className="btn btn-primary btn-sm" onClick={onResendConfirmation}>Resend confirmation</button>}
          {applying || t.teacherStatus === 'active' ? (
            !t.teacherChecks?.call
              ? <button className="btn btn-outline btn-sm" onClick={onCallDone}>✓ Call done</button>
              : applying && t.teacherChecks?.nrc && <button className="btn btn-primary btn-sm" onClick={onApprove}>Approve: class goes live</button>
          ) : null}
          <TeacherWhatsApp key={t._id} t={t} />
          {reviewBtn}
          {!t.disabled && <MessageButton user={t} className="btn btn-ghost btn-sm" />}
          <MoreMenu>
            {emailPending && !applying && <button onClick={onResendConfirmation}>Send email confirmation again</button>}
            {emailPending && <button onClick={onConfirmEmail}>Mark email as confirmed</button>}
            {feeOpen && !['rejected', 'suspended'].includes(t.teacherStatus) && <button onClick={onWaive}>Waive the onboarding fee</button>}
            {approved && <button onClick={onApprovalEmail}>{t.teacherApprovalEmailAt ? 'Send approval email again' : 'Send approval email'}</button>}
            {['rejected', 'suspended'].includes(t.teacherStatus) && <button onClick={onApprove}>Approve</button>}
            {applying && <button className="danger" onClick={onReject}>Reject…</button>}
            {t.teacherStatus === 'active' && <button className="danger" onClick={onSuspend}>Suspend…</button>}
          </MoreMenu>
        </div>
      </div>
      <dl className="trow-facts">
        <div className="wide"><dt>Email</dt><dd>{t.email} {t.emailVerifiedAt ? <span className="ok-text">✓</span> : t.verificationRequired ? <b className="warn-text">not confirmed</b> : null}</dd></div>
        <div><dt>Phone</dt><dd>{t.phone || <span className="muted">none</span>}</dd></div>
        <div><dt>Subjects</dt><dd>{t.subjects?.length ? t.subjects.join(', ') : <span className="muted">none listed</span>}</dd></div>
        <div><dt>Checks</dt><dd>{['nrc', 'call', 'qualification'].map((k) => <span key={k} className={t.teacherChecks?.[k] ? 'ok-text' : 'muted'}>{t.teacherChecks?.[k] ? '✓' : '○'} {k === 'nrc' ? 'NRC' : k === 'call' ? 'Call' : 'Qualification'}{' '}</span>)}</dd></div>
        <div><dt>Fee</dt><dd>{t.teacherFeePaidAt ? 'Paid' : t.teacherFeeWaivedAt ? 'Waived' : feeDueNow(t) ? <b className="warn-text">Due since {new Date(t.teacherFeeDueAt).toLocaleDateString()}</b> : <span className="muted">Not due (no paying student yet)</span>}</dd></div>
        <div><dt>Payout</dt><dd>{t.payout?.subaccountId ? `${t.payout.bankName} ••${t.payout.accountLast4}` : <span className="muted">not set</span>}</dd></div>
        {approved && <div><dt>Approval email</dt><dd>{t.teacherApprovalEmailAt ? new Date(t.teacherApprovalEmailAt).toLocaleDateString() : <b className="warn-text">not sent</b>}</dd></div>}
        <div><dt>Joined</dt><dd>{new Date(t.createdAt).toLocaleDateString()}</dd></div>
      </dl>
      {t.bio && <p className="trow-bio small">{t.bio}</p>}
    </div>
  );
}

function Teachers() {
  const [status, setStatus] = useState(() => new URLSearchParams(window.location.search).get('status') || '');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => { const h = setTimeout(() => setSearch(q.trim()), 300); return () => clearTimeout(h); }, [q]);
  const { data, reload } = useApi(`/admin/users?role=teacher${status ? `&teacherStatus=${status}` : ''}${search ? `&q=${encodeURIComponent(search)}` : ''}`);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [open, setOpen] = useState(null); // { id, mode: 'review' | 'reject' }

  async function setTeacher(id, next, t) {
    let note;
    if (next === 'active' && t && !(t.teacherChecks?.nrc && t.teacherChecks?.call) && !window.confirm(`You haven't ticked "NRC seen" and "Short call done" for ${t.name} yet. Approving makes their classes visible to families. Approve anyway?`)) return;
    if (next === 'suspended') {
      note = window.prompt('Reason for suspending (shown to the teacher and emailed to them):');
      if (note === null) return;
    }
    setErr('');
    try {
      const r = await api(`/admin/teachers/${id}/status`, { method: 'PATCH', body: { status: next, note } });
      setNote(`${r.user.name} is ${next === 'active' ? `approved${r.wentLive ? `, and ${r.wentLive} class${r.wentLive > 1 ? 'es are' : ' is'} now live` : ''}` : next}. ${r.emailed ? `We emailed them at ${r.user.email}.` : 'The email to them could not be sent; you can send it again from their row.'}`);
      reload();
    } catch (e) {
      setErr(e.message);
    }
  }

  async function act(path, okText) {
    setErr(''); setNote('');
    try { await api(path, { method: 'POST' }); setNote(okText); reload(); } catch (e) { setErr(e.message); }
  }
  async function confirmEmail(t) {
    setErr(''); setNote('');
    try { await api(`/admin/users/${t._id}`, { method: 'PATCH', body: { emailVerified: true } }); setNote(`${t.name}'s email is marked confirmed.`); reload(); } catch (e) { setErr(e.message); }
  }
  async function callDone(t) {
    if (!window.confirm(`Mark the short call with ${t.name} as done?`)) return;
    setErr(''); setNote('');
    try {
      const r = await api(`/admin/teachers/${t._id}/checks`, { method: 'PATCH', body: { call: true } });
      const nrc = r.user.teacherChecks?.nrc;
      setNote(r.wentLive ? `Call ticked for ${t.name}, and ${r.wentLive} class${r.wentLive > 1 ? 'es are' : ' is'} now live.` : `Call ticked for ${t.name}.${nrc ? (r.user.teacherStatus === 'active' ? '' : ' Approve them to make their class live.') : ' Open Review documents to see and tick their NRC.'}`);
      reload();
    } catch (e) { setErr(e.message); }
  }
  async function waive(t) {
    if (!window.confirm(`Waive ${t.name}'s onboarding fee? They won't need to pay it. This doesn't approve them.`)) return;
    setErr(''); setNote('');
    try { await api(`/admin/teachers/${t._id}/waive-fee`, { method: 'POST' }); setNote(`${t.name}'s onboarding fee is waived.`); reload(); } catch (e) { setErr(e.message); }
  }
  async function approvalAll() {
    if (!window.confirm('Email every approved teacher who has not had the approval email yet?')) return;
    setErr(''); setNote('');
    try { const r = await api('/admin/teachers/approval-emails', { method: 'POST' }); setNote(`Approval email sent to ${r.sent} teacher${r.sent === 1 ? '' : 's'}${r.failed ? `, ${r.failed} failed` : ''}.`); reload(); } catch (e) { setErr(e.message); }
  }
  async function resendAll() {
    if (!window.confirm('Send the confirmation email again to every teacher who has not confirmed?')) return;
    setErr(''); setNote('');
    try { const r = await api('/admin/teachers/resend-confirmations', { method: 'POST' }); setNote(`Sent to ${r.sent} teacher${r.sent === 1 ? '' : 's'}${r.failed ? `, ${r.failed} failed` : ''}.`); } catch (e) { setErr(e.message); }
  }

  return (
    <>
      <div className="teacher-search">
        <input type="search" placeholder="A teacher is calling? Type their name or phone number" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="filters">
        <button className="btn btn-outline btn-sm" onClick={resendAll}>Send confirmation to all unconfirmed</button>
        <button className="btn btn-outline btn-sm" onClick={approvalAll}>Send approval email to all approved who haven't had it</button>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All teachers</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      {err && <p className="alert">{err}</p>}
      {note && <p className="ok-note">{note}</p>}
      {data && !data.users.length && <p className="empty">Nobody here.</p>}
      <div className="list">
        {data?.users.map((t) => (
          <div key={t._id} className="list-block">
          <TeacherRow
            t={t}
            reviewOpen={open?.id === t._id}
            onReview={() => setOpen(open?.id === t._id && open.mode === 'review' ? null : { id: t._id, mode: 'review' })}
            onReject={() => setOpen({ id: t._id, mode: 'reject' })}
            onApprove={() => setTeacher(t._id, 'active', t)}
            onSuspend={() => setTeacher(t._id, 'suspended')}
            onWaive={() => waive(t)}
            onConfirmEmail={() => confirmEmail(t)}
            onResendConfirmation={() => act(`/admin/users/${t._id}/resend-confirmation`, `Confirmation email sent to ${t.email}.`)}
            onApprovalEmail={() => act(`/admin/teachers/${t._id}/approval-email`, `Approval email sent to ${t.email}.`)}
            onCallDone={() => callDone(t)}
          />
          {open?.id === t._id && (
            <TeacherReview
              teacher={t}
              mode={open.mode}
              onMode={(mode) => setOpen({ id: t._id, mode })}
              onClose={() => setOpen(null)}
              onDone={(msg) => { setNote(msg); setOpen(null); reload(); }}
              onSaved={reload}
            />
          )}
          </div>
        ))}
      </div>
    </>
  );
}

const checksCount = (t) => ['nrc', 'qualification', 'call'].filter((k) => t.teacherChecks?.[k]).length;
const checksDone = (t) => checksCount(t) === 3;

/** Documents a teacher uploaded, the admin's checklist, and the reject-with-refund form. */
function TeacherReview({ teacher, mode, onMode, onClose, onDone, onSaved }) {
  const { data, reload } = useApi(`/teacher-docs/teacher/${teacher._id}`);
  const [checks, setChecks] = useState(null);
  const [reason, setReason] = useState('');
  const [refund, setRefund] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState('');
  if (!data) return <div className="review-panel muted">Loading…</div>;
  const c = checks || { nrc: !!data.checks.nrc, qualification: !!data.checks.qualification, call: !!data.checks.call, note: data.checks.note || '' };
  const paidFee = data.fee?.status === 'successful' ? data.fee : null;

  async function openDoc(d) {
    setErr('');
    const w = window.open('', '_blank');
    try {
      const res = await fetch(`${BASE}/teacher-docs/${d._id}/file`, { headers: { Authorization: `Bearer ${localStorage.getItem('otzm_token')}` } });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || `Couldn't open it (error ${res.status})`);
      const url = URL.createObjectURL(await res.blob());
      if (w) w.location.href = url; else window.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      w?.close();
      setErr(e.message);
    }
  }
  async function saveChecks() {
    setBusy(true); setErr(''); setSaved('');
    try { const r = await api(`/admin/teachers/${teacher._id}/checks`, { method: 'PATCH', body: c }); setSaved(r.wentLive ? `Saved. ${r.wentLive} class${r.wentLive > 1 ? 'es are' : ' is'} now live.` : 'Saved.'); setChecks(null); reload(); onSaved(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  async function reject(e) {
    e.preventDefault();
    if (!reason.trim()) return setErr('Write the reason. The teacher sees it and gets it by email.');
    const refundIt = paidFee && refund;
    if (!window.confirm(`Reject ${teacher.name}${refundIt ? ` and refund ${money(paidFee.amount, paidFee.currency)}` : ''}?`)) return;
    setBusy(true); setErr('');
    try {
      const r = await api(`/admin/teachers/${teacher._id}/status`, { method: 'PATCH', body: { status: 'rejected', note: reason.trim(), refundFee: Boolean(refundIt) } });
      onDone(`${teacher.name} is rejected.${r.refunded ? ` ${money(r.refunded.amount, r.refunded.currency)} refunded.` : ''} ${r.emailed ? `We emailed them at ${teacher.email}${r.refunded ? ', including the refund' : ''}.` : 'The email to them could not be sent.'}`);
    } catch (e2) {
      setErr(`${e2.message}${refundIt ? ' Nothing was changed: the teacher is not rejected and no money moved.' : ''}`);
    } finally { setBusy(false); }
  }
  const set = (k, v) => setChecks({ ...c, [k]: v });
  async function approve() {
    if (checks) return setErr('Save the checks first.');
    if (!window.confirm(`Approve ${teacher.name}? Their classes become visible to families.`)) return;
    setBusy(true); setErr('');
    try {
      const r = await api(`/admin/teachers/${teacher._id}/status`, { method: 'PATCH', body: { status: 'active' } });
      onDone(`${teacher.name} is approved${r.wentLive ? `, and ${r.wentLive} class${r.wentLive > 1 ? 'es are' : ' is'} now live` : ''}. ${r.emailed ? 'We emailed them.' : 'The email could not be sent.'}`);
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }

  return (
    <div className="review-panel">
      <div className="review-cols">
        <div>
          <h4 className="mt0">Documents</h4>
          {!data.documents.length && <p className="muted small">Nothing uploaded yet. You can ask them with the Message button.</p>}
          {data.documents.map((d) => (
            <div key={d._id} className="small doc-file">
              <b>{d.label}:</b> <button type="button" className="linklike" onClick={() => openDoc(d)}>{d.fileName}</button>
              <span className="muted"> · {Math.round(d.size / 1024)} KB · {new Date(d.createdAt).toLocaleDateString()}{d.deleteAfter ? ` · deleted ${new Date(d.deleteAfter).toLocaleDateString()}` : ''}</span>
            </div>
          ))}
          <p className="muted small">Opening a document is recorded in the Activity log.</p>
        </div>
        <div>
          <h4 className="mt0">Checks</h4>
          <label className="check"><input type="checkbox" checked={c.nrc} onChange={(e) => set('nrc', e.target.checked)} /> NRC seen and matches their name</label>
          <label className="check"><input type="checkbox" checked={c.qualification} onChange={(e) => set('qualification', e.target.checked)} /> Qualification or proof of experience seen <span className="muted">(can follow later)</span></label>
          <label className="check"><input type="checkbox" checked={c.call} onChange={(e) => set('call', e.target.checked)} /> Short call done{data.phone ? ` (${data.phone})` : ''}</label>
          <textarea rows={2} placeholder="Notes for the team (the teacher doesn't see these)" value={c.note} onChange={(e) => set('note', e.target.value)} />
          <button className="btn btn-primary btn-sm" disabled={busy} onClick={saveChecks}>Save checks</button> {saved && <span className="ok-text small">{saved}</span>}
          {data.checks.at && <p className="muted small">Last updated {new Date(data.checks.at).toLocaleString()}</p>}
        </div>
      </div>
      {mode === 'reject' ? (
        <form className="reject-form" onSubmit={reject}>
          <h4 className="mt0">Reject {teacher.name}</h4>
          <textarea rows={2} placeholder="Reason (shown to the teacher and emailed to them)" value={reason} onChange={(e) => setReason(e.target.value)} />
          {paidFee ? (
            <label className="check"><input type="checkbox" checked={refund} onChange={(e) => setRefund(e.target.checked)} /> Refund the onboarding fee of {money(paidFee.amount, paidFee.currency)} in full</label>
          ) : (
            <p className="muted small">{data.feeWaived ? 'Their fee was waived, so there is nothing to refund.' : data.fee?.status === 'refunded' ? 'Their fee has already been refunded.' : 'No paid fee to refund.'}</p>
          )}
          <button className="btn btn-danger btn-sm" disabled={busy}>{busy ? 'Working…' : 'Reject'}</button>{' '}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onMode('review')}>Cancel</button>
        </form>
      ) : (
        ['pending_approval', 'awaiting_fee', 'pending_payment'].includes(teacher.teacherStatus) && (
          <div className="review-decide">
            <button type="button" className="btn btn-primary btn-sm" disabled={busy || !(c.nrc && c.call)} onClick={approve}>Approve: their class goes live</button>
            {!(c.nrc && c.call) && <span className="muted small">Tick "NRC seen" and "Short call done", and save, to approve.</span>}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onMode('reject')}>Reject…</button>
          </div>
        )
      )}
      {err && <p className="alert">{err}</p>}
      <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
    </div>
  );
}

function Users() {
  const params = new URLSearchParams(window.location.search);
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState(params.get('status') || '');
  const [search, setSearch] = useState('');
  const [pageNo, setPageNo] = useState(1);
  const { data, reload } = useApi(`/admin/users?${new URLSearchParams({ ...(role && { role }), ...(status && { status }), ...(search && { q: search }), page: pageNo })}`);
  const [open, setOpen] = useState(null);
  const pages = data ? Math.max(1, Math.ceil(data.total / 50)) : 1;

  return (
    <>
      <form className="filters" onSubmit={(e) => { e.preventDefault(); setPageNo(1); setSearch(q.trim()); }}>
        <input type="search" placeholder="Search name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={role} onChange={(e) => { setPageNo(1); setRole(e.target.value); }}>
          <option value="">Everyone</option><option value="student">Students</option><option value="parent">Parents</option><option value="teacher">Teachers</option><option value="admin">Admins</option>
        </select>
        <select value={status} onChange={(e) => { setPageNo(1); setStatus(e.target.value); }}>
          <option value="">Current accounts</option><option value="unconfirmed">Email not confirmed</option><option value="suspended">Suspended</option><option value="deleted">Deleted</option>
        </select>
        <CsvButton path="/admin/export/users.csv" name="onlinetuitionzm-users.csv">Download CSV</CsvButton>
      </form>
      {data && <p className="muted small">{data.total} account{data.total === 1 ? '' : 's'} · click a name to see details and actions</p>}
      <table className="table">
        <thead><tr><th>Name</th><th>Role</th><th>Email</th><th>Phone</th><th>Joined</th><th>Checks</th></tr></thead>
        <tbody>
          {data?.users.map((u) => (
            <tr key={u._id} className={u.disabled ? 'dim' : ''}>
              <td><button className="linklike" onClick={() => setOpen(u._id)}>{u.name}</button>
                {u.deletedAt ? <span className="status failed"> Deleted</span> : u.disabled && <span className="status failed"> Suspended</span>}</td>
              <td className="cap">{u.role}{u.gradeLevel ? ` · ${u.gradeLevel}` : ''}</td>
              <td>{u.deletedAt ? '—' : u.email}</td>
              <td>{u.phone}</td>
              <td>{new Date(u.createdAt).toLocaleDateString()}</td>
              <td className="nowrap small" title="Email and phone confirmed?">
                {!u.verificationRequired ? <span className="muted">Before checks</span> : <>
                  <span className={u.emailVerifiedAt ? 'ok' : 'muted'}>✉ {u.emailVerifiedAt ? '✓' : '…'}</span>{' '}
                  <span className={u.phoneVerifiedAt ? 'ok' : 'muted'}>📱 {u.phoneVerifiedAt ? '✓' : '…'}</span>
                </>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {data && !data.users.length && <p className="empty">Nobody matches.</p>}
      {pages > 1 && (
        <div className="pager">
          <button className="btn btn-ghost btn-sm" disabled={pageNo <= 1} onClick={() => setPageNo(pageNo - 1)}>← Newer</button>
          <span className="muted small">Page {pageNo} of {pages}</span>
          <button className="btn btn-ghost btn-sm" disabled={pageNo >= pages} onClick={() => setPageNo(pageNo + 1)}>Older →</button>
        </div>
      )}
      {open && <UserDrawer id={open} onClose={() => setOpen(null)} onChanged={reload} />}
    </>
  );
}

function UserDrawer({ id, onClose, onChanged }) {
  const { user: me } = useAuth();
  const { data, reload } = useApi(`/admin/users/${id}`);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [edit, setEdit] = useState(null);
  const [link, setLink] = useState(null);
  const [del, setDel] = useState(null);

  async function run(fn, ok) {
    setErr(''); setMsg('');
    try { await fn(); if (ok) setMsg(ok); reload(); onChanged(); return true; } catch (e) { setErr(e.message); return false; }
  }
  if (!data) return <div className="drawer-bg" onClick={onClose}><aside className="drawer" onClick={(e) => e.stopPropagation()}><p className="muted">Loading…</p></aside></div>;
  const u = data.user;
  const isMe = String(u._id) === String(me._id);
  const deleted = Boolean(u.deletedAt);
  const patch = (body) => api(`/admin/users/${u._id}`, { method: 'PATCH', body });

  return (
    <div className="drawer-bg" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Account of ${u.name}`}>
        <button className="drawer-close" onClick={onClose} aria-label="Close">✕</button>
        <p className="eyebrow cap">{u.role}{u.teacherStatus ? ` · ${STATUS_LABEL[u.teacherStatus] || u.teacherStatus}` : ''}</p>
        <h2 className="mt0">{u.name}</h2>
        {deleted && <p className="alert">This account was deleted on {when(u.deletedAt)}. Its payment and class records are kept.</p>}
        {u.disabled && !deleted && <p className="alert">Suspended{u.disabledReason ? `: ${u.disabledReason}` : ''}. They can't sign in.</p>}
        {msg && <p className="ok-note">{msg}</p>}
        {err && <p className="alert">{err}</p>}

        {edit ? (
          <form className="form" onSubmit={(e) => { e.preventDefault(); run(() => patch(edit), 'Saved.').then((done) => done && setEdit(null)); }}>
            <label>Name<input required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
            <label>Email<input type="email" required value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></label>
            <p className="hint">Changing the email means the new address has to be confirmed.</p>
            <label>Phone<input value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></label>
            {u.role === 'student' && (
              <>
                <label>Grade<input value={edit.gradeLevel} onChange={(e) => setEdit({ ...edit, gradeLevel: e.target.value })} /></label>
                <label>Guardian's name<input value={edit.guardianName} onChange={(e) => setEdit({ ...edit, guardianName: e.target.value })} /></label>
                <label>Guardian's phone<input value={edit.guardianPhone} onChange={(e) => setEdit({ ...edit, guardianPhone: e.target.value })} /></label>
              </>
            )}
            <div className="row-btns"><button className="btn btn-primary btn-sm">Save</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(null)}>Cancel</button></div>
          </form>
        ) : (
          <dl className="facts">
            <dt>Email</dt><dd>{deleted ? '—' : u.email} {u.verificationRequired && (u.emailVerifiedAt ? <span className="ok small">confirmed</span> : <span className="warn-text small">not confirmed</span>)}</dd>
            <dt>Phone</dt><dd>{u.phone || '—'}</dd>
            {u.gradeLevel && <><dt>Grade</dt><dd>{u.gradeLevel}</dd></>}
            {u.role === 'student' && <><dt>Guardian</dt><dd>{u.guardianName || '—'}{u.guardianPhone ? ` · ${u.guardianPhone}` : ''}</dd></>}
            {data.parents.length > 0 && <><dt>Linked parents</dt><dd>{data.parents.map((p) => p.name).join(', ')}</dd></>}
            {u.children?.length > 0 && <><dt>Children</dt><dd>{u.children.map((c) => c.name).join(', ')}</dd></>}
            {u.role === 'teacher' && <><dt>Subjects</dt><dd>{u.subjects?.join(', ') || '—'}</dd><dt>Payout</dt><dd>{u.payout?.subaccountId ? `${u.payout.bankName} ending ${u.payout.accountLast4}` : 'not set'}</dd>{u.teacherFeeWaivedAt && <><dt>Fee</dt><dd>Waived</dd></>}</>}
            <dt>Joined</dt><dd>{when(u.createdAt)}{u.termsAcceptedAt ? ' · accepted terms' : ''}</dd>
            <dt>Activity</dt><dd>{data.enrollments.length} enrollment{data.enrollments.length === 1 ? '' : 's'} · {data.counts.attempts} test{data.counts.attempts === 1 ? '' : 's'} · {data.counts.attendance} class visit{data.counts.attendance === 1 ? '' : 's'}</dd>
          </dl>
        )}

        {!deleted && !isMe && !edit && (
          <div className="drawer-actions">
            {!u.disabled && <MessageButton user={u} className="btn btn-primary btn-sm" />}
            <button className="btn btn-ghost btn-sm" onClick={() => setEdit({ name: u.name, email: u.email, phone: u.phone || '', gradeLevel: u.gradeLevel || '', guardianName: u.guardianName || '', guardianPhone: u.guardianPhone || '' })}>Edit details</button>
            <button className="btn btn-ghost btn-sm" onClick={() => run(async () => setLink(await api(`/admin/users/${u._id}/reset-link`, { method: 'POST' })))}>Password reset link</button>
            {u.verificationRequired && !u.emailVerifiedAt && <>
              <button className="btn btn-ghost btn-sm" onClick={() => run(() => api(`/admin/users/${u._id}/resend-confirmation`, { method: 'POST' }), `Confirmation email sent to ${u.email}.`)}>Send email confirmation</button>
              <button className="btn btn-ghost btn-sm" onClick={() => run(() => patch({ emailVerified: true }), 'Email marked confirmed.')}>Mark email confirmed</button>
            </>}
            {u.role !== 'admin' && (u.disabled
              ? <button className="btn btn-outline btn-sm" onClick={() => run(() => patch({ disabled: false }), 'Suspension lifted. They can sign in again.')}>Lift suspension</button>
              : <button className="btn btn-outline btn-sm" onClick={() => { const reason = window.prompt(`Suspend ${u.name}? They won't be able to sign in${u.role === 'teacher' ? ' and their tuitions will be hidden' : ''}. Reason (for your records):`); if (reason !== null) run(() => patch({ disabled: true, reason }), 'Account suspended.'); }}>Suspend</button>)}
            {u.role !== 'admin' && <button className="btn btn-danger btn-sm" onClick={() => setDel('')}>Delete account</button>}
          </div>
        )}

        {link && (
          <div className="notice reset-link">
            <span>One-time reset link, valid {link.expiresInHours} hours. Send it to them privately.</span>
            <input readOnly value={link.url} onFocus={(e) => e.target.select()} aria-label="Reset link" />
            <button className="btn btn-sun btn-sm" onClick={() => navigator.clipboard?.writeText(link.url)}>Copy</button>
          </div>
        )}
        {del !== null && (
          <form className="danger-box" onSubmit={(e) => { e.preventDefault(); run(() => api(`/admin/users/${u._id}/delete`, { method: 'POST', body: { confirmEmail: del } }), 'Account deleted.').then((done) => done && setDel(null)); }}>
            <b>Delete this account?</b>
            <p className="small">Their name, email, phone and other personal details are removed, they can't sign in, their places in classes are freed{u.role === 'teacher' ? ' and their tuitions are hidden' : ''}. Payments and class records stay, without their details, for accounting and refunds. <b>This can't be undone.</b> To just stop them signing in, use Suspend instead.</p>
            <label>Type their email address to confirm<input value={del} onChange={(e) => setDel(e.target.value)} placeholder={u.email} autoComplete="off" /></label>
            <div className="row-btns"><button className="btn btn-danger btn-sm" disabled={del.trim().toLowerCase() !== u.email}>Delete permanently</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setDel(null)}>Cancel</button></div>
          </form>
        )}

        {data.teaching.length > 0 && (
          <>
            <h3>Tuitions they teach</h3>
            <ul className="mini-list">{data.teaching.map((t) => <li key={t._id}><Link to={`/tuitions/${t._id}`}>{t.title}</Link> <span className="muted small">{priceLabel(t)} · {t.enrolledCount}/{t.capacity} · {t.published ? 'live' : 'hidden'}</span></li>)}</ul>
          </>
        )}
        {data.enrollments.length > 0 && (
          <>
            <h3>Enrollments</h3>
            <ul className="mini-list">{data.enrollments.map((e) => <li key={e._id}>{e.tutorial?.title || 'Deleted tuition'} <span className="muted small">{e.tutorial?.teacher?.name} · {e.status.replace('_', ' ')}{e.paidUntil ? ` · paid until ${new Date(e.paidUntil).toLocaleDateString()}` : ''}</span></li>)}</ul>
          </>
        )}
        {data.payments.length > 0 && (
          <>
            <h3>Payments</h3>
            <ul className="mini-list">{data.payments.map((p) => <li key={p._id}>{fmt(p.amount, p.currency)} <span className="muted small">{p.purpose === 'teacher_onboarding' ? 'onboarding fee' : p.tutorial?.title}{String(p.user?._id) !== String(u._id) ? ` · from ${p.user?.name}` : ''} · {p.status} · {new Date(p.createdAt).toLocaleDateString()}</span></li>)}</ul>
          </>
        )}
      </aside>
    </div>
  );
}

function AdminTutorials() {
  const { data, reload } = useApi('/admin/tutorials');
  const [err, setErr] = useState('');
  async function toggle(t) {
    await api(`/admin/tutorials/${t._id}`, { method: 'PATCH', body: { published: !t.published } });
    reload();
  }
  async function remove(t) {
    if (!window.confirm(`Delete "${t.title}"? This can't be undone.`)) return;
    setErr('');
    try { await api(`/admin/tutorials/${t._id}`, { method: 'DELETE' }); reload(); } catch (e) { setErr(e.message); }
  }
  return (
    <>
    {err && <p className="alert">{err}</p>}
    <p className="hint">Hide a tuition to take it off the site. Delete only works for tuitions nobody has joined or paid for.</p>
    <table className="table">
      <thead><tr><th>Tuition</th><th>Teacher</th><th>Price</th><th>Students</th><th>Status</th><th /></tr></thead>
      <tbody>
        {data?.tutorials.map((t) => (
          <tr key={t._id}>
            <td><Link to={`/tuitions/${t._id}`}>{t.title}</Link><div className="muted small">{t.subject} · {t.gradeLevel}</div></td>
            <td>{t.teacher?.name}</td>
            <td>{priceLabel(t)}</td>
            <td>{t.enrolledCount}/{t.capacity}</td>
            <td>{t.published ? <span className="status successful">Live</span> : <span className="status pending">Hidden</span>}</td>
            <td className="nowrap"><button className="btn btn-ghost btn-sm" onClick={() => toggle(t)}>{t.published ? 'Hide' : 'Show'}</button>
              <button className="btn btn-ghost btn-sm" onClick={() => remove(t)}>Delete</button></td>
          </tr>
        ))}
      </tbody>
    </table>
    </>
  );
}

function Payments() {
  const [status, setStatus] = useState('successful');
  const [purpose, setPurpose] = useState('');
  const { data, reload } = useApi(`/admin/payments?${new URLSearchParams({ ...(status && { status }), ...(purpose && { purpose }) })}`);
  const [err, setErr] = useState('');
  const [busyId, setBusyId] = useState(null);

  async function refund(p) {
    const reason = window.prompt(`Refund ${money(p.amount, p.currency)} to ${p.user?.name}? Enter the reason:`);
    if (!reason) return;
    setErr('');
    setBusyId(p._id);
    try {
      await api(`/admin/payments/${p._id}/refund`, { method: 'POST', body: { reason } });
      reload();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="filters">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Any status</option><option value="successful">Successful</option><option value="refunded">Refunded</option>
          <option value="pending">Pending</option><option value="failed">Failed</option>
        </select>
        <select value={purpose} onChange={(e) => setPurpose(e.target.value)}>
          <option value="">All payments</option><option value="enrollment">Student enrollments</option><option value="teacher_onboarding">Teacher onboarding</option>
        </select>
        <CsvButton path="/admin/export/payments.csv" name="onlinetuitionzm-payments.csv">Download CSV</CsvButton>
      </div>
      {err && <p className="alert">{err}</p>}
      <p className="hint">Refunds go back to the payer through Flutterwave (cards 3–15 days, mobile money 3–5 days) and cancel the enrollment. For split payments, check with Flutterwave how the teacher's share is recovered.</p>
      <table className="table">
        <thead><tr><th>Date</th><th>Payer</th><th>For</th><th>Amount</th><th>Teacher share</th><th>Status</th><th /></tr></thead>
        <tbody>
          {data?.payments.map((p) => (
            <tr key={p._id}>
              <td>{new Date(p.createdAt).toLocaleDateString()}</td>
              <td>{p.user?.name}<div className="muted small">{p.user?.email}</div></td>
              <td>{p.purpose === 'teacher_onboarding' ? 'Teacher onboarding' : <>{p.tutorial?.title}<div className="muted small">{p.teacher?.name}</div></>}</td>
              <td>{money(p.amount, p.currency, { zeroIsFree: false })}</td>
              <td>{p.teacherAmount != null ? money(p.teacherAmount, p.currency, { zeroIsFree: false }) : '—'}</td>
              <td>
                <span className={`status ${p.status}`}>{p.status}</span>
                {p.refund?.reason && <div className="muted small">{p.refund.reason}</div>}
                {p.error?.message && <div className="small warn-text">{p.error.message}</div>}
              </td>
              <td>{p.status === 'successful' && (
                <button className="btn btn-ghost btn-sm" disabled={busyId === p._id} onClick={() => refund(p)}>{busyId === p._id ? 'Refunding…' : 'Refund'}</button>
              )}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {data && !data.payments.length && <p className="empty">No payments match.</p>}
    </>
  );
}

function AdminReviews() {
  const { data, reload } = useApi('/reviews');
  async function toggle(r) {
    await api(`/reviews/${r._id}`, { method: 'PATCH', body: { hidden: !r.hidden } });
    reload();
  }
  if (!data) return <p className="muted">Loading…</p>;
  if (!data.reviews.length) return <p className="empty">No reviews yet.</p>;
  return (
    <table className="table">
      <thead><tr><th>Date</th><th>Rating</th><th>Review</th><th>Tuition</th><th>By</th><th /></tr></thead>
      <tbody>
        {data.reviews.map((r) => (
          <tr key={r._id} className={r.hidden ? 'dim' : ''}>
            <td>{new Date(r.createdAt).toLocaleDateString()}</td>
            <td>{'★'.repeat(r.rating)}</td>
            <td>{r.comment}</td>
            <td>{r.tutorial}<div className="muted small">{r.teacher}</div></td>
            <td>{r.student}<div className="muted small">{r.studentEmail}</div></td>
            <td><button className="btn btn-ghost btn-sm" onClick={() => toggle(r)}>{r.hidden ? 'Show' : 'Hide'}</button></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ActivityLog() {
  const [pageNo, setPageNo] = useState(1);
  const { data } = useApi(`/admin/log?page=${pageNo}`);
  if (!data) return <p className="muted">Loading…</p>;
  if (!data.entries.length) return <p className="empty">No admin actions recorded yet. Approvals, suspensions, deletions, refunds and other changes appear here.</p>;
  const pages = Math.max(1, Math.ceil(data.total / 50));
  return (
    <>
      <table className="table">
        <thead><tr><th>When</th><th>Admin</th><th>What happened</th></tr></thead>
        <tbody>{data.entries.map((e) => <tr key={e._id}><td className="nowrap">{when(e.createdAt)}</td><td>{e.admin?.name || e.actor}</td><td>{e.summary || e.action}</td></tr>)}</tbody>
      </table>
      {pages > 1 && (
        <div className="pager">
          <button className="btn btn-ghost btn-sm" disabled={pageNo <= 1} onClick={() => setPageNo(pageNo - 1)}>← Newer</button>
          <span className="muted small">Page {pageNo} of {pages}</span>
          <button className="btn btn-ghost btn-sm" disabled={pageNo >= pages} onClick={() => setPageNo(pageNo + 1)}>Older →</button>
        </div>
      )}
    </>
  );
}

const AUDIENCE_LABEL = { visitors: 'Visitors (not signed in)', student: 'Students', parent: 'Parents', teacher: 'Teachers' };
const TONE_LABEL = { info: 'News (green)', success: 'Good news (blue)', warning: 'Heads-up (yellow)', urgent: 'Urgent (red)' };
const blank = { message: '', linkUrl: '', linkLabel: '', tone: 'info', audience: [], startsAt: '', endsAt: '', dismissible: true, active: true };
// <input type="datetime-local"> wants local time without a zone
const toLocal = (d) => { if (!d) return ''; const x = new Date(d); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

function Announcements() {
  const { data, reload } = useApi('/admin/announcements');
  const [form, setForm] = useState(null);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const toggleAud = (k) => setForm({ ...form, audience: form.audience.includes(k) ? form.audience.filter((x) => x !== k) : [...form.audience, k] });

  async function save(e) {
    e.preventDefault();
    setErr('');
    const body = { ...form, startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null, endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null };
    try {
      await api(form._id ? `/admin/announcements/${form._id}` : '/admin/announcements', { method: form._id ? 'PATCH' : 'POST', body });
      setForm(null); reload();
    } catch (e2) { setErr(e2.message); }
  }
  async function toggle(a) { await api(`/admin/announcements/${a._id}`, { method: 'PATCH', body: { active: !a.active } }); reload(); }
  async function remove(a) { if (!window.confirm('Delete this announcement?')) return; await api(`/admin/announcements/${a._id}`, { method: 'DELETE' }); reload(); }
  const state = (a) => {
    const now = Date.now();
    if (!a.active) return ['Off', 'pending'];
    if (a.startsAt && new Date(a.startsAt) > now) return ['Scheduled', 'pending'];
    if (a.endsAt && new Date(a.endsAt) <= now) return ['Ended', 'failed'];
    return ['Showing', 'successful'];
  };

  return (
    <>
      <div className="section-head">
        <p className="muted mt0">Banners appear across the top of every page for the people you choose. Up to three show at once, most urgent first.</p>
        {!form && <button className="btn btn-primary btn-sm" onClick={() => setForm(blank)}>+ New announcement</button>}
      </div>
      {form && (
        <form className="card form announce-form" onSubmit={save}>
          <h3 className="mt0">{form._id ? 'Edit announcement' : 'New announcement'}</h3>
          <label>Message<textarea required rows={2} maxLength={280} value={form.message} onChange={set('message')} placeholder="e.g. Term 1 classes start on 13 January. Book a place for your child now." /></label>
          <p className="hint right">{form.message.length}/280</p>
          <div className="row">
            <label>Link (optional)<input value={form.linkUrl} onChange={set('linkUrl')} placeholder="/tuitions or https://…" /></label>
            <label>Link text<input value={form.linkLabel} maxLength={40} onChange={set('linkLabel')} placeholder="Find out more" /></label>
          </div>
          <label>Style<select value={form.tone} onChange={set('tone')}>{Object.entries(TONE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <fieldset className="aud">
            <legend>Who sees it</legend>
            <label className="check"><input type="checkbox" checked={!form.audience.length} onChange={() => setForm({ ...form, audience: [] })} /> Everyone</label>
            {Object.entries(AUDIENCE_LABEL).map(([k, l]) => <label key={k} className="check"><input type="checkbox" checked={form.audience.includes(k)} onChange={() => toggleAud(k)} /> {l}</label>)}
          </fieldset>
          <div className="row">
            <label>Start showing (optional)<input type="datetime-local" value={form.startsAt} onChange={set('startsAt')} /></label>
            <label>Stop showing (optional)<input type="datetime-local" value={form.endsAt} onChange={set('endsAt')} /></label>
          </div>
          <label className="check"><input type="checkbox" checked={form.dismissible} onChange={set('dismissible')} /> People can close it (it stays closed for them until you edit it)</label>
          <label className="check"><input type="checkbox" checked={form.active} onChange={set('active')} /> Switched on</label>
          <p className="small muted">Preview</p>
          <div className="announce-preview"><AnnouncementLine a={{ ...form, message: form.message || 'Your message appears here.' }} onClose={() => {}} /></div>
          {err && <p className="alert">{err}</p>}
          <div className="row-btns"><button className="btn btn-primary">{form._id ? 'Save changes' : 'Post announcement'}</button><button type="button" className="btn btn-ghost" onClick={() => { setForm(null); setErr(''); }}>Cancel</button></div>
        </form>
      )}
      {data && !data.announcements.length && !form && <p className="empty">No announcements yet.</p>}
      <div className="list">
        {data?.announcements.map((a) => {
          const [label, cls] = state(a);
          return (
            <div key={a._id} className="list-row">
              <span className={`dot announce-dot-${a.tone}`} />
              <div className="grow">
                <b>{a.message}</b> <span className={`status ${cls}`}>{label}</span>
                <div className="muted small">
                  {a.audience.length ? a.audience.map((x) => AUDIENCE_LABEL[x]).join(', ') : 'Everyone'}
                  {a.startsAt && ` · from ${when(a.startsAt)}`}{a.endsAt && ` · until ${when(a.endsAt)}`}
                  {a.linkUrl && ` · links to ${a.linkUrl}`} · by {a.createdBy?.name || 'admin'}
                </div>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setForm({ ...blank, ...a, linkUrl: a.linkUrl || '', linkLabel: a.linkLabel || '', startsAt: toLocal(a.startsAt), endsAt: toLocal(a.endsAt) })}>Edit</button>
              <button className="btn btn-ghost btn-sm" onClick={() => toggle(a)}>{a.active ? 'Switch off' : 'Switch on'}</button>
              <button className="btn btn-ghost btn-sm" onClick={() => remove(a)}>Delete</button>
            </div>
          );
        })}
      </div>
    </>
  );
}

function MessageSafety() {
  const [all, setAll] = useState(false);
  const { data, reload } = useApi(`/messages/admin/flagged${all ? '?all=1' : ''}`);
  const act = async (m, body) => { await api(`/messages/admin/messages/${m._id}`, { method: 'PATCH', body }); reload(); };
  return (
    <>
      <div className="section-head">
        <p className="muted mt0">Messages people reported, and messages to or from students that look like they share contact details or arrange to meet. Support requests are under <Link to="/messages">Messages</Link>.</p>
        <label className="check"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Include reviewed</label>
      </div>
      {!data ? <p className="muted">Loading…</p> : !data.items.length ? <p className="empty">Nothing to review. 🎉</p> : (
        <div className="list">
          {data.items.map((m) => (
            <div key={m._id} className={`list-row safety-row ${m.hidden ? 'dim' : ''}`}>
              <div className="grow">
                <div className="small muted">{when(m.createdAt)} · {m.sender?.name} ({m.sender?.role}) · {m.conversation?.kind === 'class' ? `class notice, ${m.conversation.tutorial}` : m.conversation?.people.join(' ↔ ')}</div>
                <p className="safety-body">"{m.body}"</p>
                <div className="small">
                  {m.reports.map((r, i) => <span key={i} className="status failed">Reported by {r.by} ({r.role}){r.reason ? `: ${r.reason}` : ''}</span>)}
                  {m.autoFlags.map((f) => <span key={f} className="status pending">Shares {f}</span>)}
                  {m.hidden && <span className="status failed">Removed</span>}
                  {m.reviewedAt && <span className="status successful">Reviewed</span>}
                </div>
              </div>
              <Link className="btn btn-ghost btn-sm" to={`/messages/${m.conversation?._id}`}>Open conversation</Link>
              <button className="btn btn-ghost btn-sm" onClick={() => act(m, { hidden: !m.hidden, reviewed: true })}>{m.hidden ? 'Restore' : 'Remove message'}</button>
              {!m.reviewedAt && <button className="btn btn-outline btn-sm" onClick={() => act(m, { reviewed: true })}>Mark reviewed</button>}
            </div>
          ))}
        </div>
      )}
      <p className="hint">To stop someone messaging, suspend their account under Users.</p>
    </>
  );
}
