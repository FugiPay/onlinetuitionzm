import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ROLE_THEMES } from '../themes.js';

const GRADES = Array.from({ length: 12 }, (_, i) => `Grade ${i + 1}`);
const ROLES = ['student', 'parent', 'teacher'];

/** /join: pick a role. Old links like /join?role=teacher go straight to that role's page. */
export function JoinChooser() {
  const [params] = useSearchParams();
  const role = params.get('role');
  if (ROLES.includes(role)) {
    const next = params.get('next');
    return <Navigate replace to={`/join/${role}${next ? `?next=${encodeURIComponent(next)}` : ''}`} />;
  }
  return (
    <div className="page container">
      <p className="eyebrow">Join onlinetuitionzm</p>
      <h1>Who's signing up?</h1>
      <div className="join-choices">
        {ROLES.map((r) => {
          const t = ROLE_THEMES[r];
          return (
            <Link key={r} to={`/join/${r}${params.get('next') ? `?next=${encodeURIComponent(params.get('next'))}` : ''}`} className={`join-choice theme-${r}`}>
              <span className="join-choice-emoji" aria-hidden>{t.emoji}</span>
              <b>{t.label}</b>
              <span>{t.chooser}</span>
              <span className="join-choice-go">Sign up as a {r} →</span>
            </Link>
          );
        })}
      </div>
      <p className="muted center">Already have an account? <Link to="/login">Sign in</Link></p>
    </div>
  );
}

/** /join/student, /join/parent, /join/teacher: each with its own look. */
export default function JoinRole() {
  const { role } = useParams();
  const [params] = useSearchParams();
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { signIn } = useAuth();
  const navigate = useNavigate();
  if (!ROLES.includes(role)) return <Navigate replace to="/join" />;
  const t = ROLE_THEMES[role];
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const tick = (k) => (e) => setForm({ ...form, [k]: e.target.checked });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = { ...form, role, acceptTerms: !!form.acceptTerms, guardianConsent: role === 'student' && !!form.guardianConsent };
      if (role === 'teacher') body.subjects = (form.subjects || '').split(',').map((s) => s.trim()).filter(Boolean);
      signIn(await api('/auth/register', { method: 'POST', body }));
      const next = params.get('next');
      navigate(next?.startsWith('/') ? next : '/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`join-page theme-${role}`}>
      <div className="container join-grid">
        <section className="join-hero">
          <p className="eyebrow">{t.eyebrow}</p>
          <h1>{t.headline}</h1>
          <p className="lead">{t.lead}</p>
          <ul className="join-perks">
            {t.perks.map(([emoji, text]) => <li key={text}><span aria-hidden>{emoji}</span>{text}</li>)}
          </ul>
          <p className="small join-switch">
            Not a {role}? {ROLES.filter((r) => r !== role).map((r, i) => (
              <span key={r}>{i > 0 && ' or '}<Link to={`/join/${r}`}>join as a {r}</Link></span>
            ))}
          </p>
        </section>

        <form className="card form join-form" onSubmit={submit}>
          <h2 className="mt0"><span aria-hidden>{t.emoji}</span> {t.formTitle}</h2>
          <label>{role === 'student' ? 'Your full name' : 'Full name'}<input required autoComplete="name" onChange={set('name')} /></label>
          <label>Email<input type="email" required autoComplete="email" onChange={set('email')} /></label>
          <label>Phone<input type="tel" autoComplete="tel" onChange={set('phone')} placeholder={role === 'teacher' ? 'For payouts and class reminders' : 'Used for mobile money'} /></label>
          <label>Password<input type="password" required minLength={8} autoComplete="new-password" onChange={set('password')} /></label>
          <p className="hint">At least 8 characters.</p>

          {role === 'student' && (
            <>
              <label>Grade
                <select required defaultValue="" onChange={set('gradeLevel')}>
                  <option value="" disabled>Choose your grade</option>
                  {GRADES.map((g) => <option key={g}>{g}</option>)}
                </select>
              </label>
              <div className="row">
                <label>Parent or guardian's name<input required onChange={set('guardianName')} /></label>
                <label>Guardian's phone<input type="tel" required onChange={set('guardianPhone')} /></label>
              </div>
              <label className="check consent">
                <input type="checkbox" required checked={!!form.guardianConsent} onChange={tick('guardianConsent')} />
                <span>My parent or guardian named above knows about this account and agrees to me using onlinetuitionzm, including live video classes.</span>
              </label>
            </>
          )}
          {role === 'parent' && (
            <p className="hint">After signing up, link your child with the 6-letter family code from their account (My space → Settings).</p>
          )}
          {role === 'teacher' && (
            <>
              <label>Subjects you teach<input placeholder="Mathematics, Science" onChange={set('subjects')} /></label>
              <label>Short bio<textarea rows={3} onChange={set('bio')} placeholder="Your experience, the grades you teach, how you like to teach" /></label>
              <p className="hint">After signing up you'll pay a one-off onboarding fee (see <Link to="/pricing">Fees</Link>), then our team approves your account.</p>
            </>
          )}

          <label className="check consent">
            <input type="checkbox" required checked={!!form.acceptTerms} onChange={tick('acceptTerms')} />
            <span>I agree to the <Link to="/terms" target="_blank">Terms of Use</Link> and have read the <Link to="/privacy" target="_blank">Privacy Policy</Link>.</span>
          </label>
          {error && <p className="alert">{error}</p>}
          <button className="btn btn-primary btn-lg block" disabled={busy}>{busy ? 'Creating account…' : t.button}</button>
          <p className="muted small center">Already have an account? <Link to="/login">Sign in</Link></p>
        </form>
      </div>
    </div>
  );
}
