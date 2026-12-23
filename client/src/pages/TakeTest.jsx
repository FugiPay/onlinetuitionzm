import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';

export default function TakeTest() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [answers, setAnswers] = useState([]);
  const [left, setLeft] = useState(null);
  const [busy, setBusy] = useState(false);
  const submitted = useRef(false);

  const load = useCallback(() => api(`/tests/${id}`).then(setData).catch((e) => setError(e.message)), [id]);
  useEffect(() => { load(); }, [load]);

  const attempt = data?.attempt;
  const inProgress = attempt && !attempt.submittedAt;
  const draftKey = `otzm_test_${id}`;

  useEffect(() => {
    if (inProgress) setAnswers(JSON.parse(localStorage.getItem(draftKey) || '[]'));
  }, [inProgress, draftKey]);
  useEffect(() => { if (inProgress) localStorage.setItem(draftKey, JSON.stringify(answers)); }, [answers, inProgress, draftKey]);

  const submit = useCallback(async () => {
    if (submitted.current) return;
    submitted.current = true;
    setBusy(true);
    try {
      await api(`/tests/${id}/submit`, { method: 'POST', body: { answers: JSON.parse(localStorage.getItem(draftKey) || '[]') } });
      localStorage.removeItem(draftKey);
      await load();
    } catch (e) {
      setError(e.message);
      submitted.current = false;
    } finally {
      setBusy(false);
    }
  }, [id, draftKey, load]);

  // Countdown; submits automatically when time runs out
  useEffect(() => {
    if (!inProgress || !data.test.timeLimitMins) return undefined;
    const end = new Date(attempt.startedAt).getTime() + data.test.timeLimitMins * 60_000;
    const tick = () => {
      const s = Math.max(0, Math.round((end - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) submit();
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [inProgress, attempt, data, submit]);

  if (error) return <div className="page container narrow"><p className="alert">{error}</p><Link to="/dashboard/tests">Back to Exam-Hub</Link></div>;
  if (!data) return <div className="page container muted">Loading…</div>;
  const { test, solutions } = data;
  const setAns = (i, v) => setAnswers((a) => { const n = [...a]; n[i] = { ...n[i], ...v }; return n; });

  async function start() {
    setBusy(true);
    try { await api(`/tests/${id}/start`, { method: 'POST' }); await load(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  // Before starting
  if (!attempt) {
    return (
      <div className="page container narrow">
        <p className="eyebrow">{test.kind === 'exam' ? 'Exam' : 'Quiz'} · {test.tutorial.title}</p>
        <h1>{test.title}</h1>
        <div className="card">
          {test.instructions && <p className="prewrap">{test.instructions}</p>}
          <ul className="facts">
            <li><b>{test.questions.length}</b> questions</li>
            <li><b>{test.maxScore}</b> marks</li>
            <li>{test.timeLimitMins ? <><b>{test.timeLimitMins}</b> minutes once you start</> : 'No time limit'}</li>
          </ul>
          <p className="muted small">You get one attempt. Your answers are saved on this device as you go.</p>
          <button className="btn btn-primary btn-lg" disabled={!data.open || busy} onClick={start}>{data.open ? 'Start now' : 'Not open'}</button>
        </div>
      </div>
    );
  }

  const done = Boolean(attempt.submittedAt);
  const view = done ? attempt.answers : answers;
  return (
    <div className="page container narrow">
      <div className="test-head">
        <div>
          <p className="eyebrow">{test.tutorial.title}</p>
          <h1>{test.title}</h1>
        </div>
        {inProgress && left != null && <div className={`timer ${left < 60 ? 'urgent' : ''}`}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</div>}
        {done && (
          <div className="result-badge">
            {attempt.needsMarking ? <><b>{attempt.score}</b>/{attempt.maxScore}<small>so far, teacher is marking</small></> : <><b>{attempt.score}</b>/{attempt.maxScore}<small>{Math.round((attempt.score / attempt.maxScore) * 100)}%</small></>}
          </div>
        )}
      </div>

      <ol className="questions">
        {test.questions.map((q, i) => {
          const a = view[i] || {};
          const sol = solutions?.[i];
          return (
            <li key={q._id} className="card question">
              <div className="q-head"><span className="q-text">{q.text}</span><span className="muted small">{q.points} mark{q.points === 1 ? '' : 's'}</span></div>
              {q.type === 'mcq' && (
                <div className="options">
                  {q.options.map((o, k) => {
                    const chosen = Number(a.choice) === k && a.choice != null;
                    const right = done && sol && sol.correctIndex === k;
                    return (
                      <label key={k} className={`option ${chosen ? 'chosen' : ''} ${right ? 'right' : ''} ${done && chosen && !right && sol ? 'wrong' : ''}`}>
                        <input type="radio" name={`q${i}`} disabled={done} checked={chosen} onChange={() => setAns(i, { choice: k })} />
                        {o}
                      </label>
                    );
                  })}
                </div>
              )}
              {q.type === 'short' && (
                <input disabled={done} value={a.text || ''} onChange={(e) => setAns(i, { text: e.target.value })} placeholder="Your answer" />
              )}
              {q.type === 'long' && (
                <textarea rows={5} disabled={done} value={a.text || ''} onChange={(e) => setAns(i, { text: e.target.value })} placeholder="Write your answer" />
              )}
              {done && (
                <div className="q-mark">
                  {a.points == null ? <span className="status pending">Waiting for teacher</span> : <span className={a.points > 0 ? 'ok' : 'muted'}>{a.points}/{q.points}</span>}
                  {q.type === 'short' && sol?.acceptedAnswers?.length > 0 && <span className="muted small"> Answer: {sol.acceptedAnswers[0]}</span>}
                  {a.feedback && <p className="feedback">💬 {a.feedback}</p>}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {inProgress && <button className="btn btn-primary btn-lg block" disabled={busy} onClick={() => window.confirm('Submit your answers? You cannot change them after.') && submit()}>{busy ? 'Submitting…' : 'Submit answers'}</button>}
      {done && <Link className="btn btn-outline" to="/dashboard/tests">Back to Exam-Hub</Link>}
    </div>
  );
}
