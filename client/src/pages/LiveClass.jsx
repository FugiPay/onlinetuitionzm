import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, DAYS } from '../api.js';
import { useApi } from '../useApi.js';

function when(next) {
  if (!next) return 'No sessions scheduled';
  const h = Math.floor(next.inMinutes / 60);
  const rel = next.inMinutes < 60 ? `in ${next.inMinutes} min` : h < 24 ? `in ${h} h` : `on ${DAYS[next.day]}`;
  return `Next class ${rel} (${DAYS[next.day]} ${next.startTime})`;
}

export default function LiveClass() {
  const { id } = useParams();
  const { data, error } = useApi(`/live/${id}`);
  const [room, setRoom] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [tab, setTab] = useState('recordings');

  // Heartbeat while in the room so attendance minutes are tracked
  useEffect(() => {
    if (!room) return undefined;
    const beat = () => api(`/live/${id}/heartbeat`, { method: 'POST' }).catch(() => {});
    const timer = setInterval(beat, 60_000);
    return () => clearInterval(timer);
  }, [room, id]);

  if (error) return <div className="page container"><p className="alert">{error.message}</p><Link to="/dashboard">Back to my space</Link></div>;
  if (!data) return <div className="page container muted">Loading…</div>;
  const isTeacher = data.role === 'teacher';
  const canJoin = isTeacher || data.role === 'admin' || data.live;

  async function join() {
    setBusy(true);
    setMsg('');
    try {
      const r = await api(`/live/${id}/join`, { method: 'POST' });
      if (r.externalLink) window.open(r.externalLink, '_blank', 'noopener');
      else setRoom(r);
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page container">
      <div className="live-head">
        <div>
          <p className="eyebrow">{data.live ? '● Live now' : 'Live class'}</p>
          <h1>{data.title}</h1>
          <p className="muted">{data.live ? `Session ${data.live.startTime}, ${data.live.durationMins} min` : when(data.next)}</p>
        </div>
        {!room && (
          <button className="btn btn-primary btn-lg" disabled={!canJoin || busy} onClick={join}>
            {busy ? 'Connecting…' : isTeacher ? (data.live ? 'Start class' : 'Open classroom') : data.live ? 'Join class' : 'Not live yet'}
          </button>
        )}
        {room && <button className="btn btn-outline" onClick={() => setRoom(null)}>Leave class</button>}
      </div>
      {msg && <p className="alert">{msg}</p>}
      {!data.inPlatform && <p className="hint">Classes open in the teacher's meeting app in a new tab.</p>}

      {room && (
        <div className="video-wrap">
          <iframe
            title="Live class"
            src={`${room.roomUrl}?t=${encodeURIComponent(room.token)}`}
            allow="camera; microphone; fullscreen; display-capture; autoplay; speaker-selection"
          />
        </div>
      )}

      {isTeacher && data.inPlatform && <p className="hint">Tip: use the Record button inside the class to save it. Recordings appear below for your enrolled students.</p>}

      <nav className="tabs">
        {data.inPlatform && <button className={tab === 'recordings' ? 'active' : ''} onClick={() => setTab('recordings')}>Recordings</button>}
        <button className={tab === 'attendance' || !data.inPlatform ? 'active' : ''} onClick={() => setTab('attendance')}>{isTeacher ? 'Attendance register' : 'My attendance'}</button>
      </nav>
      {tab === 'recordings' && data.inPlatform ? <Recordings id={id} /> : <AttendanceView id={id} teacher={isTeacher || data.role === 'admin'} />}
    </div>
  );
}

function Recordings({ id }) {
  const { data } = useApi(`/live/${id}/recordings`);
  async function open(recId) {
    const { url } = await api(`/live/${id}/recordings/${recId}`);
    window.open(url, '_blank', 'noopener');
  }
  if (!data) return <p className="muted">Loading…</p>;
  if (!data.recordings.length) return <p className="empty">No recordings yet.</p>;
  return (
    <div className="video-grid">
      {data.recordings.map((r) => (
        <button key={r.id} className="video-tile tint-sky" onClick={() => open(r.id)}>
          <span className="play">▶</span>
          {new Date(r.startedAt).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
          {r.durationSecs ? <small className="muted">{Math.round(r.durationSecs / 60)} min</small> : null}
        </button>
      ))}
    </div>
  );
}

function AttendanceView({ id, teacher }) {
  const { data } = useApi(`/live/${id}/attendance`);
  if (!data) return <p className="muted">Loading…</p>;
  if (!data.sessions.length) return <p className="empty">No attendance recorded yet.</p>;
  if (!teacher) {
    return (
      <table className="table">
        <thead><tr><th>Date</th><th>Session</th><th>Minutes in class</th></tr></thead>
        <tbody>{data.sessions.map((s, i) => <tr key={i}><td>{s.sessionDate}</td><td>{s.sessionStart}</td><td>{Math.round(s.minutes)}</td></tr>)}</tbody>
      </table>
    );
  }
  return data.sessions.map((s) => (
    <section key={s.sessionDate + s.sessionStart} className="attendance-session">
      <h3>{s.sessionDate} · {s.sessionStart} <span className="muted small">{s.students.length} of {data.enrolled} attended</span></h3>
      <table className="table">
        <thead><tr><th>Student</th><th>Grade</th><th>Joined</th><th>Minutes</th></tr></thead>
        <tbody>
          {s.students.map((st, i) => (
            <tr key={i}><td>{st.name}</td><td>{st.gradeLevel}</td><td>{new Date(st.joinedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td><td>{Math.round(st.minutes)}</td></tr>
          ))}
        </tbody>
      </table>
    </section>
  ));
}
