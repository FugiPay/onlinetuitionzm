import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../useApi.js';
import { tintFor } from '../components/TutorialCard.jsx';

const fmtDate = (d) => (d ? new Date(d).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null);
const pct = (s, m) => (m ? Math.round((s / m) * 100) : 0);

export default function ExamHub() {
  const { data } = useApi('/tests/hub');
  const [kind, setKind] = useState('');
  if (!data) return <p className="muted">Loading…</p>;
  const tests = data.tests.filter((t) => !kind || t.kind === kind);
  const filter = (
    <div className="pill-filter">
      {[['', 'Everything'], ['exam', 'Exams'], ['quiz', 'Quizzes']].map(([k, l]) => (
        <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{l}</button>
      ))}
    </div>
  );
  return data.role === 'teacher' ? <TeacherHub tests={tests} filter={filter} /> : <StudentHub tests={tests} filter={filter} parent={data.role === 'parent'} />;
}

function TeacherHub({ tests, filter }) {
  const mine = useApi('/tutorials/mine').data?.tutorials ?? [];
  return (
    <>
      <div className="section-head">
        {filter}
        {mine.length > 0 && <Link className="btn btn-primary btn-sm" to="/tests/new">+ New test</Link>}
      </div>
      <p className="hint practice-note">Tests are practice for your students. Please don't describe them as official exams, and only use past papers you have the right to share.</p>
      {!tests.length && (
        <div className="empty">
          {mine.length ? <>No tests yet. Create a practice quiz for one of your tuitions. <Link className="btn btn-primary btn-sm" to="/tests/new">Create a test</Link></>
            : <>Tests belong to a tuition. Set up a class first, then add practice quizzes to it. <Link className="btn btn-primary btn-sm" to="/teach/new">Set up a class</Link></>}
        </div>
      )}
      <div className="list">
        {tests.map((t) => (
          <div key={t._id} className="list-row">
            <span className={`dot ${tintFor(t.tutorial?.subject)}`} />
            <div className="grow">
              <b>{t.title}</b> <span className={`status ${t.kind === 'exam' ? 'st-exam' : 'st-quiz'}`}>{t.kind}</span>
              {!t.published && <span className="status pending">Draft</span>}
              <div className="muted small">
                {t.tutorial?.title} · {t.maxScore} marks · {t.submitted} submitted
                {t.average != null && ` · average ${pct(t.average, t.maxScore)}%`}
                {t.closesAt && ` · closes ${fmtDate(t.closesAt)}`}
              </div>
            </div>
            {t.toMark > 0 && <span className="status pending">{t.toMark} to mark</span>}
            <Link className="btn btn-ghost btn-sm" to={`/tests/${t._id}/results`}>Results</Link>
            <Link className="btn btn-outline btn-sm" to={`/tests/${t._id}/edit`}>Edit</Link>
          </div>
        ))}
      </div>
    </>
  );
}

function StudentHub({ tests, filter, parent }) {
  const open = tests.filter((t) => t.status === 'open' || t.status === 'in_progress');
  const upcoming = tests.filter((t) => t.status === 'upcoming');
  const done = tests.filter((t) => ['done', 'awaiting_marks', 'missed'].includes(t.status));
  const scored = done.filter((t) => t.status === 'done');
  const avg = scored.length ? Math.round(scored.reduce((n, t) => n + pct(t.score, t.maxScore), 0) / scored.length) : null;

  return (
    <>
      <div className="section-head">{filter}</div>
      <p className="hint practice-note">These tests are set by {parent ? 'your children\'s' : 'your'} teachers for practice. Marks here are not official exam results.</p>
      <div className="stats">
        <div className="stat good"><span>Average mark</span><b>{avg != null ? `${avg}%` : '–'}</b></div>
        <div className="stat"><span>Open now</span><b>{open.length}</b></div>
        <div className="stat"><span>Completed</span><b>{scored.length}</b></div>
      </div>

      <h3>Open now</h3>
      {!open.length && <p className="empty">Nothing to do right now. 🎉</p>}
      <div className="grid-cards">
        {open.map((t) => (
          <div key={t._id + t.studentId} className="tcard static">
            <div className={`tcard-band ${tintFor(t.tutorial?.subject)}`}>
              <span className="chip">{t.kind === 'exam' ? '📝 Exam' : '⚡ Quiz'}</span><span className="chip chip-soft">{t.tutorial?.subject}</span>
            </div>
            <div className="tcard-body">
              <h3>{t.title}</h3>
              <p className="muted small">{t.tutorial?.title}{parent && t.student ? ` · ${t.student}` : ''}</p>
              <p className="small">{t.maxScore} marks{t.timeLimitMins ? ` · ${t.timeLimitMins} min` : ''}{t.closesAt ? ` · closes ${fmtDate(t.closesAt)}` : ''}</p>
            </div>
            <div className="tcard-foot">
              {parent ? <span className="muted small">Waiting for your child</span> : (
                <Link className="btn btn-primary btn-sm" to={`/tests/${t._id}`}>{t.status === 'in_progress' ? 'Continue' : 'Start'}</Link>
              )}
            </div>
          </div>
        ))}
      </div>

      {upcoming.length > 0 && (
        <>
          <h3>Coming up</h3>
          <div className="list">
            {upcoming.map((t) => (
              <div key={t._id + t.studentId} className="list-row">
                <div className="grow"><b>{t.title}</b><div className="muted small">{t.tutorial?.title} · opens {fmtDate(t.opensAt)}</div></div>
              </div>
            ))}
          </div>
        </>
      )}

      <h3>Results</h3>
      {!done.length && <p className="empty">No results yet.</p>}
      <div className="list">
        {done.map((t) => (
          <div key={t._id + t.studentId} className="list-row">
            <div className="grow">
              <b>{t.title}</b>
              <div className="muted small">{t.tutorial?.title}{parent && t.student ? ` · ${t.student}` : ''}</div>
            </div>
            {t.status === 'done' && <span className={`score ${pct(t.score, t.maxScore) >= 50 ? 'pass' : 'low'}`}>{t.score}/{t.maxScore} · {pct(t.score, t.maxScore)}%</span>}
            {t.status === 'awaiting_marks' && <span className="status pending">Being marked</span>}
            {t.status === 'missed' && <span className="status failed">Missed</span>}
            {!parent && t.status !== 'missed' && <Link className="btn btn-ghost btn-sm" to={`/tests/${t._id}`}>Review</Link>}
          </div>
        ))}
      </div>
    </>
  );
}
