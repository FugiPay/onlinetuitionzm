import { Link } from 'react-router-dom';
import { DAYS, endTime } from '../api.js';
import { tintFor } from './TutorialCard.jsx';

// Weekly timetable, Monday first
const ORDER = [1, 2, 3, 4, 5, 6, 0];

export default function WeekPlanner({ sessions }) {
  if (!sessions.length) return <p className="empty">No sessions yet. Your timetable fills in as you join tutorials.</p>;
  const today = new Date().getDay();
  return (
    <div className="week">
      {ORDER.map((d) => {
        const list = sessions.filter((s) => s.day === d);
        return (
          <div key={d} className={`week-day ${d === today ? 'today' : ''} ${list.length ? '' : 'rest'}`}>
            <div className="week-head">{DAYS[d].slice(0, 3)}{d === today && <small>Today</small>}</div>
            {list.map((s, i) => (
              <div key={i} className={`slot ${tintFor(s.subject)}`}>
                <div className="slot-time">{s.startTime}–{endTime(s.startTime, s.durationMins)}</div>
                <div className="slot-title">{s.title}</div>
                <Link to={`/live/${s.tutorialId}`}>Classroom →</Link>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
