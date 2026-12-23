import { useState } from 'react';
import { api } from '../api.js';
import { useApi } from '../useApi.js';
import { useAuth } from '../auth.jsx';
import { Stars, StarInput } from './Stars.jsx';

export default function Reviews({ tutorialId, onChange }) {
  const { user } = useAuth();
  const { data, reload } = useApi(`/reviews/tutorial/${tutorialId}`);
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState('');
  if (!data) return null;
  const draft = form ?? { rating: data.mine?.rating ?? 0, comment: data.mine?.comment ?? '' };

  async function submit(e) {
    e.preventDefault();
    setMsg('');
    try {
      await api(`/reviews/tutorial/${tutorialId}`, { method: 'POST', body: draft });
      setForm(null);
      reload();
      onChange?.();
      setMsg('Thanks for your review!');
    } catch (err) {
      setMsg(err.message);
    }
  }

  return (
    <section className="reviews">
      <h2>Reviews</h2>
      {user?.role === 'student' && data.eligibility?.ok && (
        <form className="card form review-form" onSubmit={submit}>
          <b>{data.mine ? 'Update your review' : 'How is this tutorial going?'}</b>
          <StarInput value={draft.rating} onChange={(rating) => setForm({ ...draft, rating })} />
          <textarea rows={3} maxLength={1500} placeholder="What do you like? What could be better? (optional)" value={draft.comment}
            onChange={(e) => setForm({ ...draft, comment: e.target.value })} />
          <button className="btn btn-primary btn-sm" disabled={!draft.rating}>{data.mine ? 'Update review' : 'Post review'}</button>
          {msg && <p className={msg.startsWith('Thanks') ? 'ok' : 'alert'}>{msg}</p>}
        </form>
      )}
      {user?.role === 'student' && data.eligibility && !data.eligibility.ok && data.eligibility.reason.includes('attending') && (
        <p className="hint">{data.eligibility.reason}.</p>
      )}
      {!data.reviews.length && <p className="muted">No reviews yet.</p>}
      <div className="review-list">
        {data.reviews.map((r) => (
          <article key={r._id} className="review">
            <div className="review-head"><Stars value={r.rating} /><span className="muted small">{r.student} · {new Date(r.createdAt).toLocaleDateString()}</span></div>
            {r.comment && <p>{r.comment}</p>}
            {r.reply && <p className="reply"><b>Teacher:</b> {r.reply.text}</p>}
          </article>
        ))}
      </div>
    </section>
  );
}
