import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApi } from '../useApi.js';

export default function TestResults() {
  const { id } = useParams();
  const { data, reload } = useApi(`/tests/${id}/results`);
  const [openId, setOpenId] = useState(null);
  if (!data) return <div className="page container muted">Loading…</div>;
  const { test, attempts } = data;
  const submitted = attempts.filter((a) => a.submittedAt);
  const avg = submitted.length ? Math.round(submitted.reduce((n, a) => n + a.score / a.maxScore, 0) / submitted.length * 100) : null;

  return (
    <div className="page container">
      <p className="eyebrow">Results</p>
      <h1>{test.title}</h1>
      <div className="stats">
        <div className="stat"><span>Submitted</span><b>{submitted.length}</b></div>
        <div className="stat good"><span>Class average</span><b>{avg != null ? `${avg}%` : '–'}</b></div>
        <div className="stat"><span>To mark</span><b>{submitted.filter((a) => a.needsMarking).length}</b></div>
      </div>
      {!attempts.length && <p className="empty">No attempts yet.</p>}
      <div className="list">
        {attempts.map((a) => (
          <div key={a._id} className="list-block">
            <div className="list-row">
              <div className="grow">
                <b>{a.student?.name}</b>
                <div className="muted small">{a.submittedAt ? `Submitted ${new Date(a.submittedAt).toLocaleString()}` : 'In progress'}{a.late ? ' · late' : ''}</div>
              </div>
              {a.submittedAt && <span className="score">{a.score}/{a.maxScore}</span>}
              {a.needsMarking && <span className="status pending">Needs marking</span>}
              {a.submittedAt && <button className="btn btn-ghost btn-sm" onClick={() => setOpenId(openId === a._id ? null : a._id)}>{openId === a._id ? 'Close' : 'Mark / view'}</button>}
            </div>
            {openId === a._id && <Marking attempt={a} test={test} onSaved={reload} />}
          </div>
        ))}
      </div>
      <Link to="/dashboard/tests">← Back to Exam-Hub</Link>
    </div>
  );
}

function Marking({ attempt, test, onSaved }) {
  const [marks, setMarks] = useState(() => Object.fromEntries(attempt.answers.map((a, i) => [i, { points: a.points ?? '', feedback: a.feedback || '' }])));
  const [msg, setMsg] = useState('');
  async function save() {
    setMsg('');
    const body = {};
    test.questions.forEach((q, i) => {
      if (marks[i].points !== '' && marks[i].points != null) body[i] = { points: Number(marks[i].points), feedback: marks[i].feedback };
    });
    try {
      await api(`/tests/attempts/${attempt._id}`, { method: 'PATCH', body: { marks: body } });
      onSaved();
    } catch (e) {
      setMsg(e.message);
    }
  }
  return (
    <div className="marking">
      {test.questions.map((q, i) => {
        const a = attempt.answers[i] || {};
        const shown = q.type === 'mcq' ? (q.options[a.choice] ?? '—') : a.text || '—';
        return (
          <div key={i} className="mark-row">
            <div className="grow">
              <div className="small muted">Q{i + 1} · {q.type === 'mcq' ? 'Multiple choice' : q.type === 'short' ? 'Short answer' : 'Written'}</div>
              <div><b>{q.text}</b></div>
              <div className="prewrap answer">{shown}</div>
            </div>
            <div className="mark-inputs">
              <input type="number" min="0" max={q.points} step="0.5" value={marks[i].points} onChange={(e) => setMarks({ ...marks, [i]: { ...marks[i], points: e.target.value } })} aria-label={`Marks for question ${i + 1}`} />
              <span className="muted small">/ {q.points}</span>
              <input placeholder="Feedback (optional)" value={marks[i].feedback} onChange={(e) => setMarks({ ...marks, [i]: { ...marks[i], feedback: e.target.value } })} />
            </div>
          </div>
        );
      })}
      {msg && <p className="alert">{msg}</p>}
      <button className="btn btn-primary btn-sm" onClick={save}>Save marks</button>
    </div>
  );
}
