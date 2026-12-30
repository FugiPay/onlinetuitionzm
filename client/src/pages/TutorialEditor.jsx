import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, DAYS } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useFeatures } from '../features.js';
import { isChecked } from '../components/NextStep.jsx';

const GRADES = Array.from({ length: 12 }, (_, i) => `Grade ${i + 1}`);
const EMPTY = {
  title: '', subject: '', gradeLevel: 'Grade 1', description: '', price: 0, billing: 'monthly', startDate: '', endDate: '', capacity: 20,
  meetingLink: '', published: true, schedule: [{ day: 1, startTime: '16:00', durationMins: 60 }], videos: [],
};

export default function TutorialEditor() {
  const features = useFeatures();
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [t, setT] = useState(id ? null : EMPTY);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (id) api(`/tutorials/${id}`).then(({ tutorial }) => setT({ ...tutorial, startDate: tutorial.startDate?.slice(0, 10) || '', endDate: tutorial.endDate?.slice(0, 10) || '' })).catch((e) => setError(e.message));
  }, [id]);

  if (user.role !== 'teacher') return <div className="page container"><p className="alert">Only teachers can create tuitions.</p></div>;
  // Since 1.28 every teacher can prepare classes straight after sign-up; only rejected or suspended teachers can't
  if (['rejected', 'suspended'].includes(user.teacherStatus)) {
    return <div className="page container narrow"><p className="alert">{user.teacherStatus === 'suspended' ? 'Your teacher account is suspended.' : "Your teacher application wasn't approved."}</p><Link to="/dashboard">Go to my space →</Link></div>;
  }
  const checked = isChecked(user);
  if (!t) return <div className="page container muted">{error || 'Loading…'}</div>;

  const set = (k, v) => setT({ ...t, [k]: v });
  const setItem = (list, i, k, v) => set(list, t[list].map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const removeItem = (list, i) => set(list, t[list].filter((_, j) => j !== i));

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    const body = {
      title: t.title, subject: t.subject, gradeLevel: t.gradeLevel, description: t.description,
      price: Number(t.price), billing: t.billing || 'monthly', capacity: Number(t.capacity), meetingLink: t.meetingLink, published: t.published || t.readyToPublish,
      ...(t.billing === 'term' && { startDate: t.startDate, endDate: t.endDate }),
      schedule: t.schedule.map((s) => ({ ...s, day: Number(s.day), durationMins: Number(s.durationMins) })),
      videos: t.videos.filter((v) => v.title && v.url),
    };
    try {
      const res = await api(id ? `/tutorials/${id}` : '/tutorials', { method: id ? 'PATCH' : 'POST', body });
      navigate(checked ? `/tuitions/${res.tutorial._id}` : '/dashboard?saved=1');
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <div className="page container narrow">
      <h1>{id ? 'Edit tuition' : params.get('welcome') ? 'Welcome! Set up your first class' : 'New tuition'}</h1>
      {!checked && !id && (
        <p className="notice">Takes about 2 minutes, and you can change anything later. Your class stays private until we've seen your NRC and had a short call with you. Nothing to pay to start.</p>
      )}
      <form className="card form" onSubmit={save}>
        <label>Title<input required value={t.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Grade 7 Maths Exam Prep" /></label>
        <div className="row">
          <label>Subject<input required value={t.subject} onChange={(e) => set('subject', e.target.value)} placeholder="Mathematics" /></label>
          <label>Grade
            <select value={t.gradeLevel} onChange={(e) => set('gradeLevel', e.target.value)}>
              {GRADES.map((g) => <option key={g}>{g}</option>)}
            </select>
          </label>
        </div>
        <label>Description<textarea rows={4} value={t.description || ''} onChange={(e) => set('description', e.target.value)} /></label>
        <div className="row">
          <label>Billing
            <select value={t.billing || 'monthly'} onChange={(e) => set('billing', e.target.value)}>
              <option value="monthly">Monthly (standard)</option>
              <option value="term">Fixed-term course, one payment</option>
            </select>
          </label>
          <label>{t.billing === 'term' ? 'Price for the whole course' : 'Price per month'} (0 = free)<input type="number" min="0" step="0.01" required value={t.price} onChange={(e) => set('price', e.target.value)} /></label>
          <label>Class size<input type="number" min="1" required value={t.capacity} onChange={(e) => set('capacity', e.target.value)} /></label>
        </div>
        {t.billing === 'term' && (
          <div className="row">
            <label>Course starts<input type="date" required value={t.startDate || ''} onChange={(e) => set('startDate', e.target.value)} /></label>
            <label>Course ends<input type="date" required min={t.startDate || undefined} value={t.endDate || ''} onChange={(e) => set('endDate', e.target.value)} /></label>
          </div>
        )}
        <p className="hint">{t.billing === 'term'
          ? 'Students pay once and attend every class between these dates. Enrollment closes after the end date.'
          : 'Students pay each month to keep their seat. This is the standard option.'}</p>
        <label>Live class link<input type="url" value={t.meetingLink || ''} onChange={(e) => set('meetingLink', e.target.value)} placeholder={features.video ? 'Optional: Zoom, Google Meet or Teams link' : 'Zoom, Google Meet or Teams link'} /></label>
        <p className="hint">{features.video
          ? 'Classes run in the onlinetuitionzm classroom. This link is only used if in-platform video is switched off, and only enrolled students see it.'
          : 'Students join your class on this link (Zoom, Google Meet or Teams), so add one before your first class. Only enrolled students see it.'}</p>

        <fieldset>
          <legend>Weekly schedule</legend>
          {t.schedule.map((s, i) => (
            <div key={i} className="row tight">
              <select value={s.day} onChange={(e) => setItem('schedule', i, 'day', e.target.value)}>
                {DAYS.map((d, n) => <option key={d} value={n}>{d}</option>)}
              </select>
              <input type="time" required value={s.startTime} onChange={(e) => setItem('schedule', i, 'startTime', e.target.value)} />
              <select value={s.durationMins} onChange={(e) => setItem('schedule', i, 'durationMins', e.target.value)}>
                {[30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}
              </select>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeItem('schedule', i)} aria-label="Remove session">✕</button>
            </div>
          ))}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('schedule', [...t.schedule, { day: 1, startTime: '16:00', durationMins: 60 }])}>+ Add session</button>
        </fieldset>

        <fieldset>
          <legend>Study videos</legend>
          {t.videos.map((v, i) => (
            <div key={v._id || i} className="row tight">
              <input placeholder="Title" value={v.title} onChange={(e) => setItem('videos', i, 'title', e.target.value)} />
              <input type="url" placeholder="https://…" value={v.url} onChange={(e) => setItem('videos', i, 'url', e.target.value)} />
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeItem('videos', i)} aria-label="Remove video">✕</button>
            </div>
          ))}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('videos', [...t.videos, { title: '', url: '' }])}>+ Add video</button>
        </fieldset>

        {Number(t.price) > 0 && t.published && !user.payout?.subaccountId && (
          <p className="alert">Paid tuitions need a payout account before students can see them. <Link to="/dashboard/payouts">Add one</Link>, or untick "Visible to students" to save a draft.</p>
        )}
        <label className="check"><input type="checkbox" checked={t.published} onChange={(e) => set('published', e.target.checked)} /> {isChecked(user) ? 'Visible to students' : "Publish as soon as I'm checked"}</label>
        {!isChecked(user) && <p className="hint">Families can't see your class until we've checked your NRC and had a short call with you. Tick this and it goes live straight after.</p>}
        {error && <p className="alert">{error}</p>}
        <button className="btn btn-primary btn-lg block" disabled={saving}>{saving ? 'Saving…' : 'Save tuition'}</button>
      </form>
    </div>
  );
}
