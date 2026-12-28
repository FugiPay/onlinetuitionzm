import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, DAYS, money } from '../api.js';
import { useApi } from '../useApi.js';
import { tintFor } from '../components/TutorialCard.jsx';

export default function ParentHome() {
  const { data, reload } = useApi('/family/children');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState(null);

  async function link(e) {
    e.preventDefault();
    setMsg('');
    try {
      await api('/family/children', { method: 'POST', body: { code } });
      setCode('');
      reload();
    } catch (err) {
      setMsg(err.message);
    }
  }

  if (!data) return <p className="muted">Loading…</p>;
  const selected = open || data.children[0]?._id;

  return (
    <>
      {data.children.length > 0 && (
        <div className="child-tabs">
          {data.children.map((c) => (
            <button key={c._id} className={selected === c._id ? 'on' : ''} onClick={() => setOpen(c._id)}>
              <span className="avatar">{c.name[0]}</span>{c.name}<small>{c.gradeLevel}</small>
            </button>
          ))}
        </div>
      )}
      {selected && <ChildOverview id={selected} />}

      <form className="card form link-child" onSubmit={link}>
        <h3 className="mt0">{data.children.length ? 'Add another child' : 'Link your child'}</h3>
        <p className="muted small">Your child can find their 6-letter family code under <b>My space → Settings</b> in their own account.</p>
        <div className="row tight">
          <input required maxLength={6} placeholder="e.g. NQX3NW" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          <button className="btn btn-primary">Link child</button>
        </div>
        {msg && <p className="alert">{msg}</p>}
      </form>
    </>
  );
}

function ChildOverview({ id }) {
  const { data } = useApi(`/family/children/${id}`);
  if (!data) return <p className="muted">Loading…</p>;
  const { child, classes, payments, marks } = data;
  return (
    <div className="child-overview">
      <div className="section-head">
        <h2 className="mt0">{child.name.split(' ')[0]}'s classes</h2>
        <Link to="/tuitions">Find tuition for {child.name.split(' ')[0]} →</Link>
      </div>
      {!classes.length && <div className="empty">Not in any tuitions yet. <Link className="btn btn-primary btn-sm" to="/tuitions">Find a tuition</Link></div>}
      <div className="grid-cards">
        {classes.map((c) => (
          <div key={c._id} className="tcard static">
            <div className={`tcard-band ${tintFor(c.subject)}`}><span className="chip">{c.subject}</span></div>
            <div className="tcard-body">
              <h3>{c.title}</h3>
              <p className="muted small">with {c.teacher}</p>
              <p className="small">{c.schedule.map((s) => `${DAYS[s.day].slice(0, 3)} ${s.startTime}`).join(' · ')}</p>
            </div>
            <div className="tcard-foot small">
              <span><b>{c.sessionsAttended}</b> session{c.sessionsAttended === 1 ? '' : 's'} attended</span>
              <span>{c.minutesInClass} min</span>
            </div>
          </div>
        ))}
      </div>
      <h3 className="spaced">Practice test marks</h3>
      {marks.length ? (
        <table className="table">
          <thead><tr><th>Date</th><th>Test</th><th>Tuition</th><th>Mark</th></tr></thead>
          <tbody>
            {marks.map((m) => (
              <tr key={m._id}>
                <td>{new Date(m.submittedAt).toLocaleDateString()}</td>
                <td>{m.test} <span className="muted small">({m.kind})</span></td>
                <td>{m.tutorial}</td>
                <td>{m.awaitingMarks ? <span className="status pending">Being marked</span> : <b>{m.score}/{m.maxScore} · {Math.round((m.score / m.maxScore) * 100)}%</b>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="empty">No marks yet.</p>}
      <h3 className="spaced">Payments</h3>
      {payments.length ? (
        <table className="table">
          <thead><tr><th>Date</th><th>Tuition</th><th>Amount</th><th>Paid by</th><th>Status</th></tr></thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p._id}>
                <td>{new Date(p.createdAt).toLocaleDateString()}</td><td>{p.tutorial}</td>
                <td>{money(p.amount, p.currency, { zeroIsFree: false })}</td><td>{p.paidBy}</td>
                <td><span className={`status ${p.status}`}>{p.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="empty">No payments yet.</p>}
    </div>
  );
}
