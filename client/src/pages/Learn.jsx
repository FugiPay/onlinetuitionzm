import { Link } from 'react-router-dom';
import { ACTIVITIES, SUBJECTS, subjectBySlug } from '../learn/data.js';
import { loadProgress, totalStars } from '../learn/progress.js';
import TipCards from '../learn/TipCards.jsx';

export function Stars({ n, of = 3 }) {
  return <span className="stars-row" aria-label={`${n} of ${of} stars`}>{Array.from({ length: of }, (_, i) => <span key={i} className={i < n ? 'on' : ''}>★</span>)}</span>;
}

export function ActivityCard({ a, progress }) {
  const p = progress[a.id];
  const s = subjectBySlug(a.subject);
  return (
    <Link to={`/learn/${a.subject}/${a.id}`} className={`act-card tone-${s.tone}`}>
      <span className="act-emoji" aria-hidden>{a.emoji}</span>
      <b>{a.title}</b>
      <span className="muted small">{a.about}</span>
      <span className="act-foot"><span className="chip">{a.grades}</span>{p ? <Stars n={p.stars} /> : <span className="small">Play →</span>}</span>
    </Link>
  );
}

export default function Learn() {
  const progress = loadProgress();
  const stars = totalStars(progress);
  return (
    <div className="page container">
      <div className="lab-head">
        <div>
          <p className="eyebrow">Learning Lab · free for everyone</p>
          <h1>Learn by playing</h1>
          <p className="lead">Pick a subject, play a quick game and collect stars. When you're ready for more, join a live class with a real teacher.</p>
        </div>
        <div className="star-total" title="Stars you've collected on this device"><span>★</span><b>{stars}</b><small>stars collected</small></div>
      </div>

      <div className="subject-grid">
        {SUBJECTS.map((s) => (
          <Link key={s.slug} to={`/learn/${s.slug}`} className={`subject-tile tone-${s.tone}`}>
            <span className="subject-emoji" aria-hidden>{s.emoji}</span>
            <b>{s.name}</b>
            <span className="small">{ACTIVITIES.filter((a) => a.subject === s.slug).length} games · live classes</span>
          </Link>
        ))}
      </div>

      <h2>All games</h2>
      <div className="act-grid">{ACTIVITIES.map((a) => <ActivityCard key={a.id} a={a} progress={progress} />)}</div>

      <h2>Study tips</h2>
      <TipCards count={4} />
    </div>
  );
}
