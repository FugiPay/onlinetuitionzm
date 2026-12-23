import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApi } from '../useApi.js';
import { api, DAYS, endTime, money, termDates } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useFeatures } from '../features.js';
import { tintFor } from '../components/TutorialCard.jsx';
import Reviews from '../components/Reviews.jsx';
import { RatingBadge } from '../components/Stars.jsx';

export default function TutorialDetail() {
  const features = useFeatures();
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, error, loading, reload } = useApi(`/tutorials/${id}`);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const kids = useApi(user?.role === 'parent' ? '/family/children' : null).data?.children;
  const [childId, setChildId] = useState('');

  if (loading && !data) return <div className="page container muted">Loading…</div>;
  if (error) return <div className="page container"><p className="alert">{error.message}</p></div>;
  const t = data.tutorial;
  const hasAccess = t.access === 'enrolled' || t.access === 'teacher';
  const full = t.enrolledCount >= t.capacity;

  async function enroll() {
    if (!user) return navigate(`/join?next=/tutorials/${id}`);
    setBusy(true);
    setMsg('');
    try {
      const res = await api(`/tutorials/${id}/enroll`, { method: 'POST', body: user.role === 'parent' ? { studentId: childId || kids?.[0]?._id } : undefined });
      if (res.checkoutUrl) window.location.assign(res.checkoutUrl);
      else reload();
    } catch (e) {
      setMsg(e.message);
      setBusy(false);
    }
  }

  return (
    <div className="page container detail">
      <div className={`detail-hero ${tintFor(t.subject)}`}>
        <div>
          <span className="chip">{t.subject}</span> <span className="chip chip-soft">{t.gradeLevel}</span>
          <h1>{t.title}</h1>
          <p>with <b>{t.teacher?.name}</b> · <RatingBadge avg={t.ratingAvg ?? 0} count={t.ratingCount ?? 0} />{t.teacher?.ratingCount ? <span className="muted small"> · teacher ★ {t.teacher.ratingAvg.toFixed(1)} overall</span> : null}</p>
        </div>
      </div>

      <div className="detail-grid">
        <div>
          <h2>About this tutorial</h2>
          <p className="prewrap">{t.description || 'The teacher has not added a description yet.'}</p>
          {t.teacher?.bio && (<><h3>About the teacher</h3><p className="muted">{t.teacher.bio}</p></>)}

          <h2>Weekly schedule</h2>
          <ul className="schedule">
            {t.schedule.map((s, i) => (
              <li key={i}><b>{DAYS[s.day]}</b><span>{s.startTime}–{endTime(s.startTime, s.durationMins)}</span></li>
            ))}
            {!t.schedule.length && <li className="muted">Schedule to be announced</li>}
          </ul>

          {t.videos?.length > 0 && (
            <>
              <h2>Study videos</h2>
              <ul className="videos">
                {t.videos.map((v) => (
                  <li key={v._id}>
                    {hasAccess ? <a href={v.url} target="_blank" rel="noreferrer">▶ {v.title}</a> : <span>🔒 {v.title}</span>}
                  </li>
                ))}
              </ul>
            </>
          )}
          <Reviews tutorialId={t._id} onChange={reload} />
        </div>

        <aside className="enroll-box">
          <div className="price">{money(t.price, t.currency)}</div>
          {t.price > 0 && <p className="price-per">{t.billing === 'term' ? 'for the whole course' : 'per month'}</p>}
          {t.billing === 'term' && <p className="small"><b>Course runs {termDates(t)}</b></p>}
          {t.price > 0 && (t.billing === 'term'
            ? <p className="muted small">One payment covers every class from the start date to the end date. No monthly charges.</p>
            : <p className="muted small">Billed monthly. Each payment covers every class for one month.{features.sms ? " We'll text a reminder before the next one is due." : ''}</p>)}
          <p className="muted small">{Math.max(0, t.capacity - t.enrolledCount)} of {t.capacity} seats left</p>
          {t.access === 'teacher' && (
            <>
              <Link className="btn btn-primary block" to={`/live/${t._id}`}>Open classroom</Link>
              <Link className="btn btn-outline block" to={`/teach/${t._id}`}>Edit tutorial</Link>
            </>
          )}
          {t.access === 'enrolled' && (
            <>
              <p className="ok">You're enrolled 🎉</p>
              {t.enrollment?.paidUntil && (
                <p className="small">Paid until <b>{new Date(t.enrollment.paidUntil).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}</b></p>
              )}
              {t.enrollment?.canRenew && (
                <button className="btn btn-sun block" disabled={busy} onClick={enroll}>{busy ? 'Opening checkout…' : 'Renew for another month'}</button>
              )}
              <Link className="btn btn-primary block" to={`/live/${t._id}`}>Go to live classroom</Link>
            </>
          )}
          {user?.role === 'parent' && kids?.length > 1 && (
            <select value={childId} onChange={(e) => setChildId(e.target.value)} aria-label="Which child">
              {kids.map((k) => <option key={k._id} value={k._id}>{k.name}</option>)}
            </select>
          )}
          {user?.role === 'parent' && kids && !kids.length && <p className="muted small"><Link to="/dashboard">Link your child</Link> first to enroll them.</p>}
          {!hasAccess && user?.role !== 'teacher' && user?.role !== 'admin' && !(user?.role === 'parent' && !kids?.length) && (
            <button className="btn btn-primary block" disabled={busy || full} onClick={enroll}>
              {full ? 'Class is full' : busy ? 'Opening checkout…' : t.access === 'expired' ? 'Subscribe again' : user?.role === 'parent' ? `Enroll ${kids?.length === 1 ? kids[0].name.split(' ')[0] : 'my child'}${t.price ? ' and pay' : ' for free'}` : t.price ? 'Enroll and pay' : 'Enroll for free'}
            </button>
          )}
          {t.access === 'pending_payment' && <p className="muted small">Your last payment wasn't completed. You can try again.</p>}
          {t.access === 'expired' && <p className="muted small">{t.billing === 'term' ? 'This course has ended for you.' : 'Your monthly access has ended. Subscribe again to rejoin.'}</p>}
          {msg && <p className="alert">{msg}</p>}
          <p className="muted tiny">Secure payment by Flutterwave. Card and mobile money accepted.</p>
        </aside>
      </div>
    </div>
  );
}
