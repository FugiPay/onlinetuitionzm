import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useApi } from '../useApi.js';

const ago = (d) => {
  if (!d) return '';
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};
const ROLE_WORD = { student: 'Student', parent: 'Parent', teacher: 'Teacher', admin: 'onlinetuitionzm team' };

export default function Messages() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data, reload } = useApi('/messages/conversations');
  const [composing, setComposing] = useState(false);

  // Keep the list fresh while the page is open
  useEffect(() => { const t = setInterval(reload, 30000); return () => clearInterval(t); }, [reload]);

  return (
    <div className={`page container messages-page theme-${user.role === 'admin' ? 'admin' : user.role}`}>
      <div className="section-head">
        <div>
          <p className="eyebrow">Messages</p>
          <h1 className="mt0">Messages</h1>
        </div>
        <button className="btn btn-primary" onClick={() => setComposing(true)}>+ New message</button>
      </div>
      <div className={`msg-layout ${id ? 'has-open' : ''}`}>
        <aside className="msg-list">
          {!data ? <p className="muted">Loading…</p> : !data.conversations.length ? (
            <p className="empty">No messages yet. {user.role === 'admin' ? 'Support requests appear here.' : 'Start one with "New message".'}</p>
          ) : data.conversations.map((c) => (
            <Link key={c._id} to={`/messages/${c._id}`} className={`msg-item ${String(c._id) === id ? 'on' : ''} ${c.unread ? 'unread' : ''}`}>
              <span className="msg-ava" aria-hidden>{c.kind === 'class' ? '📌' : c.kind === 'support' ? '💬' : c.overseen ? '👀' : c.title[0]}</span>
              <span className="msg-meta">
                <b>{c.title}</b>
                <span className="small muted">{c.overseen ? "Your child's conversation · " : ''}{c.lastText}</span>
              </span>
              <span className="small muted nowrap">{ago(c.lastMessageAt)}{c.unread && <i className="msg-dot" aria-label="unread" />}</span>
            </Link>
          ))}
        </aside>
        <section className="msg-thread">
          {id ? <Thread key={id} id={id} onSent={reload} /> : <div className="msg-empty muted">Choose a conversation, or start a new one.</div>}
        </section>
      </div>
      {composing && <Compose onClose={() => setComposing(false)} onDone={reload} />}
    </div>
  );
}

function Thread({ id, onSent }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef(null);

  const load = useCallback(async () => {
    try { setData(await api(`/messages/conversations/${id}`)); setErr(''); } catch (e) { setErr(e.message); }
  }, [id]);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [data?.messages.length]);

  async function send(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      await api(`/messages/conversations/${id}/messages`, { method: 'POST', body: { text } });
      setText('');
      await load();
      onSent();
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }
  async function report(m) {
    const reason = window.prompt('What is wrong with this message? The onlinetuitionzm team will look at it.');
    if (reason === null) return;
    try { await api(`/messages/messages/${m._id}/report`, { method: 'POST', body: { reason } }); load(); } catch (e2) { setErr(e2.message); }
  }

  if (!data) return err ? <p className="alert">{err}</p> : <p className="muted">Loading…</p>;
  const c = data.conversation;
  return (
    <>
      <header className="msg-head">
        <Link to="/messages" className="msg-back" aria-label="Back to conversations">←</Link>
        <div>
          <b>{c.title}</b>
          <div className="small muted">
            {c.kind === 'class' ? 'Class notices from the teacher' : c.people.map((p) => `${p.name.split(' ')[0]} (${ROLE_WORD[p.role] || p.role})`).join(' · ')}
          </div>
        </div>
      </header>
      {c.supervised && (
        <p className="msg-safety">🛡️ {c.kind === 'class' ? 'Enrolled students and their parents can read these notices.' : "The student's parent or guardian can read this conversation, and onlinetuitionzm checks messages for safety."} Keep contact on onlinetuitionzm and never share personal contact details or arrange to meet.</p>
      )}
      <div className="msg-body">
        {!data.messages.length && <p className="muted center">No messages yet. Say hello!</p>}
        {data.messages.map((m) => (
          <div key={m._id} className={`mrow ${m.mine ? 'mine' : ''}`}>
            <div className={`mbubble ${m.hidden ? 'removed' : ''}`}>
              {!m.mine && <b className="mbubble-who">{m.sender?.name}{m.sender?.role === 'admin' ? ' · onlinetuitionzm' : ''}</b>}
              <p>{m.body}</p>
              <span className="mbubble-time">{ago(m.createdAt)}
                {!m.mine && !m.hidden && (m.reported ? ' · reported' : <> · <button className="linklike" onClick={() => report(m)}>Report</button></>)}
                {m.autoFlags?.length > 0 && <span className="warn-text"> · flagged: {m.autoFlags.join(', ')}</span>}
              </span>
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      {err && <p className="alert">{err}</p>}
      {c.canWrite ? (
        <form className="msg-compose" onSubmit={send}>
          <textarea rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message…"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(min-width: 760px)').matches) send(e); }} />
          <button className="btn btn-primary" disabled={busy || !text.trim()}>{busy ? 'Sending…' : 'Send'}</button>
        </form>
      ) : (
        <p className="hint center">{c.kind === 'class' ? 'Only the teacher posts here. To ask something, message the teacher directly.' : "You can read this conversation, but you can't write in it."}</p>
      )}
    </>
  );
}

function Compose({ onClose, onDone }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data } = useApi(user.role === 'admin' ? null : '/messages/contacts');
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);
  const [to, setTo] = useState(null);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function searchUsers(e) {
    e.preventDefault();
    const r = await api(`/admin/users?q=${encodeURIComponent(q)}`);
    setFound(r.users.filter((u) => u.role !== 'admin').map((u) => ({ _id: u._id, name: u.name, role: u.role, via: [u.email] })));
  }
  async function start(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const body = to.kind === 'support' ? { support: true } : to.kind === 'class' ? { classOf: to._id } : { to: to._id };
      const r = await api('/messages/conversations', { method: 'POST', body: { ...body, text } });
      onDone(); onClose(); navigate(`/messages/${r.conversationId}`);
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }
  const people = user.role === 'admin' ? found || [] : data?.contacts || [];

  return (
    <div className="drawer-bg" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="New message">
        <button className="drawer-close" onClick={onClose} aria-label="Close">✕</button>
        <h2 className="mt0">New message</h2>
        {!to ? (
          <>
            {user.role === 'admin' ? (
              <form className="filters" onSubmit={searchUsers}><input type="search" placeholder="Find someone by name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn btn-outline btn-sm">Search</button></form>
            ) : (
              <p className="muted small">You can message {user.role === 'teacher' ? 'students in your classes and their parents' : user.role === 'parent' ? "your children's teachers" : 'your teachers'}, and the onlinetuitionzm team.</p>
            )}
            {data?.support && <button className="pick" onClick={() => setTo({ kind: 'support', name: 'onlinetuitionzm team' })}><span className="msg-ava">💬</span><span><b>onlinetuitionzm team</b><span className="small muted">Help with your account, payments or anything else</span></span></button>}
            {data?.boards?.map((b) => <button key={b._id} className="pick" onClick={() => setTo({ kind: 'class', _id: b._id, name: `${b.title} · class notice` })}><span className="msg-ava">📌</span><span><b>Class notice: {b.title}</b><span className="small muted">To every enrolled student and their parents</span></span></button>)}
            {people.map((p) => <button key={p._id} className="pick" onClick={() => setTo({ kind: 'person', ...p })}><span className="msg-ava">{p.name[0]}</span><span><b>{p.name}</b><span className="small muted">{ROLE_WORD[p.role]}{p.via?.length ? ` · ${p.via.join(', ')}` : ''}</span></span></button>)}
            {data && !people.length && user.role !== 'admin' && <p className="hint">Nobody to message yet. Once {user.role === 'teacher' ? 'students join your tuitions' : 'you join a tuition'}, {user.role === 'teacher' ? 'they and their parents' : 'the teacher'} will appear here.</p>}
          </>
        ) : (
          <form className="form" onSubmit={start}>
            <p>To <b>{to.name}</b> <button type="button" className="linklike" onClick={() => setTo(null)}>change</button></p>
            <textarea required rows={5} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write your message…" />
            {(to.role === 'student' || user.role === 'student' || to.kind === 'class') && <p className="hint">The student's parent or guardian can read this conversation. Keep contact on onlinetuitionzm.</p>}
            {err && <p className="alert">{err}</p>}
            <button className="btn btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send'}</button>
          </form>
        )}
      </aside>
    </div>
  );
}
