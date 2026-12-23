import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApi } from '../useApi.js';

const blank = (type) => ({ type, text: '', points: 1, options: type === 'mcq' ? ['', ''] : [], correctIndex: 0, acceptedAnswers: type === 'short' ? [''] : [] });
const toLocal = (d) => (d ? new Date(new Date(d).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');

export default function TestEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const tutorials = useApi('/tutorials/mine').data?.tutorials;
  const [t, setT] = useState(id ? null : { tutorial: '', title: '', kind: 'quiz', instructions: '', timeLimitMins: '', opensAt: '', closesAt: '', showAnswersAfterSubmit: true, published: false, questions: [blank('mcq')] });
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    if (!id) return;
    Promise.all([api(`/tests/${id}`), api(`/tests/${id}/results`)])
      .then(([{ test }, { attempts }]) => {
        setT({ ...test, tutorial: test.tutorial._id ?? test.tutorial, opensAt: toLocal(test.opensAt), closesAt: toLocal(test.closesAt), timeLimitMins: test.timeLimitMins ?? '' });
        setLocked(attempts.length > 0);
      })
      .catch((e) => setError(e.message));
  }, [id]);

  if (!t || !tutorials) return <div className="page container muted">{error || 'Loading…'}</div>;
  if (!t.tutorial && tutorials[0]) t.tutorial = tutorials[0]._id;

  const set = (k, v) => setT({ ...t, [k]: v });
  const setQ = (i, v) => set('questions', t.questions.map((q, j) => (j === i ? { ...q, ...v } : q)));
  const move = (i, d) => { const qs = [...t.questions]; [qs[i], qs[i + d]] = [qs[i + d], qs[i]]; set('questions', qs); };

  async function save(e) {
    e.preventDefault();
    setError('');
    const body = {
      ...t,
      timeLimitMins: t.timeLimitMins ? Number(t.timeLimitMins) : undefined,
      opensAt: t.opensAt ? new Date(t.opensAt).toISOString() : null,
      closesAt: t.closesAt ? new Date(t.closesAt).toISOString() : null,
      questions: t.questions.map((q) => ({
        ...q, points: Number(q.points),
        options: q.type === 'mcq' ? q.options.filter((o) => o.trim()) : [],
        acceptedAnswers: q.type === 'short' ? q.acceptedAnswers.filter((a) => a.trim()) : [],
      })),
    };
    if (locked) delete body.questions;
    try {
      await api(id ? `/tests/${id}` : '/tests', { method: id ? 'PATCH' : 'POST', body });
      navigate('/dashboard/tests');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="page container narrow">
      <h1>{id ? 'Edit test' : 'New test'}</h1>
      <form className="card form" onSubmit={save}>
        <div className="row">
          <label>Tutorial
            <select value={t.tutorial} disabled={Boolean(id)} onChange={(e) => set('tutorial', e.target.value)}>
              {tutorials.map((x) => <option key={x._id} value={x._id}>{x.title}</option>)}
            </select>
          </label>
          <label>Type
            <select value={t.kind} onChange={(e) => set('kind', e.target.value)}>
              <option value="quiz">Quiz (practice)</option><option value="exam">Exam</option>
            </select>
          </label>
        </div>
        <label>Title<input required value={t.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Fractions check" /></label>
        <label>Instructions<textarea rows={2} value={t.instructions || ''} onChange={(e) => set('instructions', e.target.value)} /></label>
        <div className="row">
          <label>Time limit (min)<input type="number" min="1" value={t.timeLimitMins} onChange={(e) => set('timeLimitMins', e.target.value)} placeholder="None" /></label>
          <label>Opens<input type="datetime-local" value={t.opensAt} onChange={(e) => set('opensAt', e.target.value)} /></label>
          <label>Closes<input type="datetime-local" value={t.closesAt} onChange={(e) => set('closesAt', e.target.value)} /></label>
        </div>

        <fieldset>
          <legend>Questions {locked && <small className="muted">(locked: students have started)</small>}</legend>
          {t.questions.map((q, i) => (
            <div key={i} className="q-edit">
              <div className="row tight">
                <b>Q{i + 1}</b>
                <select disabled={locked} value={q.type} onChange={(e) => setQ(i, { ...blank(e.target.value), text: q.text, points: q.points })}>
                  <option value="mcq">Multiple choice</option><option value="short">Short answer (auto-marked)</option><option value="long">Written answer (you mark)</option>
                </select>
                <input disabled={locked} type="number" min="0" value={q.points} onChange={(e) => setQ(i, { points: e.target.value })} aria-label="Marks" title="Marks" />
                <button type="button" className="btn btn-ghost btn-sm" disabled={locked || i === 0} onClick={() => move(i, -1)} aria-label="Move up">↑</button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={locked || t.questions.length === 1} onClick={() => set('questions', t.questions.filter((_, j) => j !== i))} aria-label="Remove question">✕</button>
              </div>
              <textarea disabled={locked} required rows={2} value={q.text} onChange={(e) => setQ(i, { text: e.target.value })} placeholder="Question" />
              {q.type === 'mcq' && q.options.map((o, k) => (
                <div key={k} className="row tight option-edit">
                  <input type="radio" disabled={locked} name={`c${i}`} checked={q.correctIndex === k} onChange={() => setQ(i, { correctIndex: k })} title="Correct answer" />
                  <input disabled={locked} value={o} onChange={(e) => setQ(i, { options: q.options.map((x, n) => (n === k ? e.target.value : x)) })} placeholder={`Option ${k + 1}`} />
                  {q.options.length > 2 && <button type="button" className="btn btn-ghost btn-sm" disabled={locked} onClick={() => setQ(i, { options: q.options.filter((_, n) => n !== k), correctIndex: Math.min(q.correctIndex, q.options.length - 2) })}>✕</button>}
                </div>
              ))}
              {q.type === 'mcq' && !locked && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQ(i, { options: [...q.options, ''] })}>+ Option</button>}
              {q.type === 'short' && (
                <input disabled={locked} value={q.acceptedAnswers.join(', ')} onChange={(e) => setQ(i, { acceptedAnswers: e.target.value.split(',').map((x) => x.trim()) })} placeholder="Accepted answers, separated by commas" />
              )}
            </div>
          ))}
          {!locked && (
            <div className="row">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('questions', [...t.questions, blank('mcq')])}>+ Multiple choice</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('questions', [...t.questions, blank('short')])}>+ Short answer</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('questions', [...t.questions, blank('long')])}>+ Written answer</button>
            </div>
          )}
        </fieldset>
        <label className="check"><input type="checkbox" checked={t.showAnswersAfterSubmit} onChange={(e) => set('showAnswersAfterSubmit', e.target.checked)} /> Show correct answers after students submit</label>
        <label className="check"><input type="checkbox" checked={t.published} onChange={(e) => set('published', e.target.checked)} /> Published (students can see it)</label>
        {error && <p className="alert">{error}</p>}
        <div className="row">
          <button className="btn btn-primary">Save test</button>
          <Link className="btn btn-ghost" to="/dashboard/tests">Cancel</Link>
        </div>
      </form>
    </div>
  );
}
