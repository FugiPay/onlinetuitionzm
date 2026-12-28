import { useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { useApi } from '../useApi.js';
import { api, BASE, money, priceLabel } from '../api.js';
import BarChart from '../components/BarChart.jsx';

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
      {data.pendingTeachers > 0 && (
        <div className="notice">
          <span><b>{data.pendingTeachers} teacher{data.pendingTeachers > 1 ? 's' : ''}</b> waiting for approval.</span>
          <Link className="btn btn-sun btn-sm" to="/admin/teachers">Review now</Link>
        </div>
      )}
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
    </>
  );
}

const TEACHER_FUNNEL = [['pending_payment', 'Signed up, not paid'], ['pending_approval', 'Paid, waiting for approval'], ['active', 'Approved'], ['rejected', 'Rejected'], ['suspended', 'Suspended']];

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
  pending_payment: 'Unpaid', pending_approval: 'Waiting for approval', active: 'Approved', rejected: 'Rejected', suspended: 'Suspended',
};

function Teachers() {
  const [status, setStatus] = useState('');
  const { data, reload } = useApi(`/admin/users?role=teacher${status ? `&teacherStatus=${status}` : ''}`);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');

  async function setTeacher(id, next) {
    let note;
    if (next !== 'active') {
      note = window.prompt(next === 'rejected' ? 'Reason for rejecting (shown to the teacher):' : 'Reason for suspending (shown to the teacher):');
      if (note === null) return;
    }
    setErr('');
    try {
      await api(`/admin/teachers/${id}/status`, { method: 'PATCH', body: { status: next, note } });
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
  async function waive(t) {
    if (!window.confirm(`Approve ${t.name} without the onboarding fee?`)) return;
    setErr(''); setNote('');
    try { await api(`/admin/teachers/${t._id}/status`, { method: 'PATCH', body: { status: 'active', waiveFee: true } }); setNote(`${t.name} is approved without the fee.`); reload(); } catch (e) { setErr(e.message); }
  }
  async function resendAll() {
    if (!window.confirm('Send the confirmation email again to every teacher who has not confirmed?')) return;
    setErr(''); setNote('');
    try { const r = await api('/admin/teachers/resend-confirmations', { method: 'POST' }); setNote(`Sent to ${r.sent} teacher${r.sent === 1 ? '' : 's'}${r.failed ? `, ${r.failed} failed` : ''}.`); } catch (e) { setErr(e.message); }
  }

  return (
    <>
      <div className="filters">
        <button className="btn btn-outline btn-sm" onClick={resendAll}>Send confirmation to all unconfirmed</button>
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
          <div key={t._id} className="list-row">
            <div className="grow">
              <b>{t.name}</b> <span className={`status st-${t.teacherStatus}`}>{STATUS_LABEL[t.teacherStatus]}</span>
              <div className="muted small">{t.email}{t.phone ? ` · ${t.phone}` : ''} · {t.subjects?.join(', ') || 'No subjects listed'}</div>
              {t.bio && <div className="small">{t.bio}</div>}
              <div className="muted small">
                Email: {t.emailVerifiedAt ? 'confirmed' : t.verificationRequired ? <b className="warn-text">not confirmed</b> : 'not needed (older account)'}
                {' · '}Payout: {t.payout?.subaccountId ? `${t.payout.bankName} ending ${t.payout.accountLast4}` : t.teacherStatus === 'active' ? 'not set yet' : 'set after paying'}
                {t.teacherFeeWaivedAt && ' · Fee waived'}
              </div>
            </div>
            {!t.emailVerifiedAt && t.verificationRequired && (
              <>
                <button className="btn btn-ghost btn-sm" onClick={() => act(`/admin/users/${t._id}/resend-confirmation`, `Confirmation email sent to ${t.email}.`)}>Send confirmation again</button>
                <button className="btn btn-ghost btn-sm" onClick={() => confirmEmail(t)}>Mark email confirmed</button>
              </>
            )}
            {t.teacherStatus === 'pending_payment' && (
              <button className="btn btn-outline btn-sm" onClick={() => waive(t)}>Approve without fee</button>
            )}
            {t.teacherStatus !== 'active' && t.teacherStatus !== 'pending_payment' && (
              <button className="btn btn-primary btn-sm" onClick={() => setTeacher(t._id, 'active')}>Approve</button>
            )}
            {t.teacherStatus === 'pending_approval' && (
              <button className="btn btn-ghost btn-sm" onClick={() => setTeacher(t._id, 'rejected')}>Reject</button>
            )}
            {t.teacherStatus === 'active' && (
              <button className="btn btn-ghost btn-sm" onClick={() => setTeacher(t._id, 'suspended')}>Suspend</button>
            )}
          </div>
        ))}
      </div>
    </>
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
        <tbody>{data.entries.map((e) => <tr key={e._id}><td className="nowrap">{when(e.createdAt)}</td><td>{e.admin?.name}</td><td>{e.summary || e.action}</td></tr>)}</tbody>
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
