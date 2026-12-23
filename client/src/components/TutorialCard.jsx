import { Link } from 'react-router-dom';
import { DAYS, priceLabel, termDates } from '../api.js';
import { RatingBadge } from './Stars.jsx';

const TINTS = ['tint-sun', 'tint-sky', 'tint-leaf', 'tint-coral', 'tint-lilac'];
export const tintFor = (s = '') => TINTS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];

export default function TutorialCard({ t }) {
  const days = [...new Set(t.schedule.map((s) => DAYS[s.day].slice(0, 3)))].join(' · ');
  const left = Math.max(0, t.capacity - t.enrolledCount);
  return (
    <Link to={`/tutorials/${t._id}`} className="tcard">
      <div className={`tcard-band ${tintFor(t.subject)}`}>
        <span className="chip">{t.subject}</span>
        <span className="chip chip-soft">{t.gradeLevel}</span>
      </div>
      <div className="tcard-body">
        <h3>{t.title}</h3>
        <p className="muted small">with {t.teacher?.name || 'your teacher'} · <RatingBadge avg={t.ratingAvg ?? 0} count={t.ratingCount ?? 0} /></p>
        <div className="tcard-meta">
          <span>{days || 'Schedule TBA'}{t.billing === 'term' && termDates(t) ? ` · ${termDates(t)}` : ''}</span>
          <span className={left <= 3 ? 'warn' : ''}>{left === 0 ? 'Full' : `${left} seats left`}</span>
        </div>
      </div>
      <div className="tcard-foot">
        <strong>{priceLabel(t)}</strong>
        <span className="arrow" aria-hidden>→</span>
      </div>
    </Link>
  );
}
