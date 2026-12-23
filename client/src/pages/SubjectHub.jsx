import { Link, useParams } from 'react-router-dom';
import { useApi } from '../useApi.js';
import { activitiesFor, subjectBySlug } from '../learn/data.js';
import { loadProgress } from '../learn/progress.js';
import TipCards from '../learn/TipCards.jsx';
import TutorialCard from '../components/TutorialCard.jsx';
import { ActivityCard } from './Learn.jsx';

export default function SubjectHub() {
  const { subject } = useParams();
  const s = subjectBySlug(subject);
  const { data, loading } = useApi(s ? '/tutorials' : null);
  if (!s) return <div className="page container"><h1>Subject not found</h1><Link to="/learn">Back to the Learning Lab</Link></div>;
  const tutorials = (data?.tutorials ?? []).filter((t) => s.match.test(t.subject));
  const progress = loadProgress();

  return (
    <div className="page container">
      <section className={`subject-hero tone-${s.tone}`}>
        <span className="subject-hero-emoji" aria-hidden>{s.emoji}</span>
        <div>
          <p className="crumbs"><Link to="/learn">Learning Lab</Link> / {s.name}</p>
          <h1>{s.name}</h1>
          <p className="lead">{s.blurb}</p>
        </div>
      </section>

      <h2>Play and practise</h2>
      <div className="act-grid">{activitiesFor(s.slug).map((a) => <ActivityCard key={a.id} a={a} progress={progress} />)}</div>

      <div className="section-head">
        <h2>Live {s.name} classes</h2>
        <Link to="/tutorials">See all tutorials →</Link>
      </div>
      {loading && <p className="muted">Loading classes…</p>}
      {!loading && tutorials.length === 0 && (
        <div className="empty-note">
          <p>No live {s.name} classes are open right now. New teachers join all the time, so check back soon.</p>
          <Link className="btn btn-outline btn-sm" to="/join?role=teacher">Are you a {s.name} teacher? Teach here</Link>
        </div>
      )}
      <div className="grid-cards">{tutorials.map((t) => <TutorialCard key={t._id} t={t} />)}</div>

      <h2>{s.name} tips</h2>
      <TipCards subject={s.slug} count={3} />
    </div>
  );
}
