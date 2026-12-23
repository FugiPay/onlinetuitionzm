import { useState } from 'react';
import { Link } from 'react-router-dom';
import { TIPS, subjectBySlug } from './data.js';
import { shuffle } from './progress.js';

/** Flip cards: tap a card to reveal the tip. */
export default function TipCards({ subject, count = 3 }) {
  const pool = subject ? TIPS.filter((t) => !t.subject || t.subject === subject) : TIPS;
  const [tips, setTips] = useState(() => shuffle(pool).slice(0, count));
  const [open, setOpen] = useState([]);
  const flip = (i) => setOpen((o) => (o.includes(i) ? o.filter((x) => x !== i) : [...o, i]));

  return (
    <div>
      <div className="tip-grid">
        {tips.map((t, i) => (
          <div key={t.title} className="tip-wrap">
            <button className={`tip-card ${open.includes(i) ? 'open' : ''}`} onClick={() => flip(i)} aria-expanded={open.includes(i)}>
              <span className="tip-front"><span className="tip-emoji">{t.emoji}</span><b>{t.title}</b><small>Tap to read the tip</small></span>
              <span className="tip-back">{t.text}</span>
            </button>
            {open.includes(i) && t.subject && t.subject !== subject && (
              <Link className="tip-link" to={`/learn/${t.subject}`}>Practise {subjectBySlug(t.subject).name} →</Link>
            )}
          </div>
        ))}
      </div>
      <div className="tip-actions">
        <button className="btn btn-ghost btn-sm" onClick={() => { setTips(shuffle(pool).slice(0, count)); setOpen([]); }}>🔀 Show me other tips</button>
        {!subject && <Link className="btn btn-ghost btn-sm" to="/learn">🎮 Try a learning game</Link>}
      </div>
    </div>
  );
}
