import { useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { useApi } from '../useApi.js';
import { api, money, priceLabel } from '../api.js';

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
      </nav>
      <Routes>
        <Route index element={<Overview />} />
        <Route path="teachers" element={<Teachers />} />
        <Route path="users" element={<Users />} />
        <Route path="tuitions" element={<AdminTutorials />} />
        <Route path="tutorials" element={<Navigate replace to="/admin/tuitions" />} />
        <Route path="payments" element={<Payments />} />
        <Route path="reviews" element={<AdminReviews />} />
      </Routes>
    </div>
  );
}

const fmt = (n, c) => money(n, c, { zeroIsFree: false });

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
    </>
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
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [search, setSearch] = useState('');
  const { data, reload } = useApi(`/admin/users?${new URLSearchParams({ ...(role && { role }), ...(search && { q: search }) })}`);

  const [link, setLink] = useState(null);
  async function resetLink(u) {
    const res = await api(`/admin/users/${u._id}/reset-link`, { method: 'POST' });
    setLink({ name: u.name, ...res });
  }
  async function confirmEmail(u) {
    await api(`/admin/users/${u._id}`, { method: 'PATCH', body: { emailVerified: true } });
    reload();
  }
  async function toggle(u) {
    await api(`/admin/users/${u._id}`, { method: 'PATCH', body: { disabled: !u.disabled } });
    reload();
  }

  return (
    <>
      <form className="filters" onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); }}>
        <input type="search" placeholder="Search name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">Everyone</option><option value="student">Students</option><option value="teacher">Teachers</option><option value="admin">Admins</option>
        </select>
      </form>
      {data && <p className="muted small">{data.total} account{data.total === 1 ? '' : 's'}</p>}
      {link && (
        <div className="notice reset-link">
          <span>One-time password reset link for <b>{link.name}</b>, valid for {link.expiresInHours} hours. Send it to them privately (for example by WhatsApp). Anyone with this link can set the password.</span>
          <input readOnly value={link.url} onFocus={(e) => e.target.select()} aria-label="Reset link" />
          <span className="nowrap">
            <button className="btn btn-sun btn-sm" onClick={() => navigator.clipboard?.writeText(link.url)}>Copy</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setLink(null)}>Close</button>
          </span>
        </div>
      )}
      <table className="table">
        <thead><tr><th>Name</th><th>Role</th><th>Email</th><th>Phone</th><th>Joined</th><th>Checks</th><th /></tr></thead>
        <tbody>
          {data?.users.map((u) => (
            <tr key={u._id} className={u.disabled ? 'dim' : ''}>
              <td>{u.name}{u.disabled && <span className="status failed"> Blocked</span>}</td>
              <td className="cap">{u.role}{u.gradeLevel ? ` · ${u.gradeLevel}` : ''}</td>
              <td>{u.email}</td>
              <td>{u.phone}</td>
              <td>{new Date(u.createdAt).toLocaleDateString()}</td>
              <td className="nowrap small" title="Email and phone confirmed?">
                {!u.verificationRequired ? <span className="muted">Before checks</span> : <>
                  <span className={u.emailVerifiedAt ? 'ok' : 'muted'}>✉ {u.emailVerifiedAt ? '✓' : '…'}</span>{' '}
                  <span className={u.phoneVerifiedAt ? 'ok' : 'muted'}>📱 {u.phoneVerifiedAt ? '✓' : '…'}</span>
                </>}
              </td>
              <td className="nowrap">
                {u.verificationRequired && !u.emailVerifiedAt && <button className="btn btn-ghost btn-sm" onClick={() => confirmEmail(u)}>Mark email confirmed</button>}
                <button className="btn btn-ghost btn-sm" onClick={() => resetLink(u)}>Reset link</button>
                {u.role !== 'admin' && <button className="btn btn-ghost btn-sm" onClick={() => toggle(u)}>{u.disabled ? 'Unblock' : 'Block'}</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function AdminTutorials() {
  const { data, reload } = useApi('/admin/tutorials');
  async function toggle(t) {
    await api(`/admin/tutorials/${t._id}`, { method: 'PATCH', body: { published: !t.published } });
    reload();
  }
  return (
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
            <td><button className="btn btn-ghost btn-sm" onClick={() => toggle(t)}>{t.published ? 'Hide' : 'Show'}</button></td>
          </tr>
        ))}
      </tbody>
    </table>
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
