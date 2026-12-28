import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';

const KEY = 'otzm_dismissed';
const ICON = { info: '📣', success: '🎉', warning: '⚠️', urgent: '🚨' };
const readDismissed = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

/** One banner line per announcement, under the header. */
export function AnnouncementLine({ a, onClose }) {
  const external = a.linkUrl && /^https:\/\//i.test(a.linkUrl);
  return (
    <div className={`announce announce-${a.tone}`} role={a.tone === 'urgent' ? 'alert' : 'status'}>
      <div className="container announce-inner">
        <span className="announce-icon" aria-hidden>{ICON[a.tone] || ICON.info}</span>
        <p className="announce-text">
          {a.message}
          {a.linkUrl && (external
            ? <> <a href={a.linkUrl} target="_blank" rel="noreferrer">{a.linkLabel || 'Find out more'} ↗</a></>
            : <> <Link to={a.linkUrl}>{a.linkLabel || 'Find out more'} →</Link></>)}
        </p>
        {a.dismissible && onClose && <button className="announce-close" onClick={onClose} aria-label="Hide this announcement">✕</button>}
      </div>
    </div>
  );
}

export default function AnnouncementBar() {
  const { user, ready } = useAuth();
  const [list, setList] = useState([]);
  const [dismissed, setDismissed] = useState(readDismissed);
  const role = user?.role || 'visitors';

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    api('/announcements').then((r) => alive && setList(r.announcements || [])).catch(() => {});
    return () => { alive = false; };
  }, [ready, role]);

  const shown = list.filter((a) => !(a.dismissible && dismissed[a._id] === a.version));
  if (!shown.length) return null;
  const close = (a) => {
    const next = { ...readDismissed(), [a._id]: a.version };
    localStorage.setItem(KEY, JSON.stringify(next));
    setDismissed(next);
  };
  return <div className="announce-stack">{shown.map((a) => <AnnouncementLine key={a._id} a={a} onClose={() => close(a)} />)}</div>;
}
