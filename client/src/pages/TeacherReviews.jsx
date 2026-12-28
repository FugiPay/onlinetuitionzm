import { useState } from 'react';
import { api } from '../api.js';
import { useApi } from '../useApi.js';
import { Stars } from '../components/Stars.jsx';

export default function TeacherReviews() {
  const { data, reload } = useApi('/reviews/mine');
  const [replying, setReplying] = useState({});
  if (!data) return <p className="muted">Loading…</p>;

  async function reply(id) {
    await api(`/reviews/${id}/reply`, { method: 'POST', body: { text: replying[id] } });
    setReplying({ ...replying, [id]: undefined });
    reload();
  }

  return (
    <>
      <div className="stats">
        <div className="stat good"><span>Your rating</span><b>{data.ratingCount ? `★ ${data.ratingAvg.toFixed(1)}` : '–'}</b></div>
        <div className="stat"><span>Reviews</span><b>{data.ratingCount}</b></div>
      </div>
      {!data.reviews.length && <p className="empty">No reviews yet. Students can review your tuition after attending a class, and reviews show here and on your tuition page.</p>}
      <div className="review-list">
        {data.reviews.map((r) => (
          <article key={r._id} className="review card">
            <div className="review-head"><Stars value={r.rating} /><span className="muted small">{r.student} · {r.tutorial?.title} · {new Date(r.createdAt).toLocaleDateString()}</span></div>
            {r.comment && <p>{r.comment}</p>}
            {r.reply && replying[r._id] === undefined && <p className="reply"><b>You replied:</b> {r.reply.text}</p>}
            {replying[r._id] !== undefined ? (
              <div className="row tight">
                <input value={replying[r._id]} onChange={(e) => setReplying({ ...replying, [r._id]: e.target.value })} placeholder="Write a short, kind reply" />
                <button className="btn btn-primary btn-sm" disabled={!replying[r._id]?.trim()} onClick={() => reply(r._id)}>Send</button>
              </div>
            ) : (
              <button className="btn btn-ghost btn-sm" onClick={() => setReplying({ ...replying, [r._id]: r.reply?.text || '' })}>{r.reply ? 'Edit reply' : 'Reply'}</button>
            )}
          </article>
        ))}
      </div>
    </>
  );
}
