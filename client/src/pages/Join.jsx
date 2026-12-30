import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, money } from '../api.js';
import { useApi } from '../useApi.js';
import { useAuth } from '../auth.jsx';
import { ROLE_THEMES } from '../themes.js';
import GoogleButton from '../components/GoogleButton.jsx';

/** Reads the name and email inside a Google credential, only to show who is signing up. The server checks it properly. */
function googleProfile(credential) {
  try {
    const part = credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(atob(part).split('').map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''));
    const { name, email } = JSON.parse(json);
    return { name, email };
  } catch {
    return { name: '', email: '' };
  }
}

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
  const fees = useApi('/fees').data;
  const { role } = useParams();
  const [params] = useSearchParams();
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [google, setGoogle] = useState(null); // { credential, name, email } once they pick a Google account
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
      try {
        const f = JSON.parse(localStorage.getItem('otzm_from') || 'null');
        if (f && Date.now() - f.at < 30 * 86400000) body.from = f.code; // invite links count for 30 days
      } catch { /* ignore */ }
      if (role === 'teacher') body.subjects = (form.subjects || '').split(',').map((s) => s.trim()).filter(Boolean);
      if (google) {
        delete body.password;
        delete body.email;
        body.credential = google.credential;
        if (!body.name) body.name = google.name;
      }
      let res;
      try {
        res = await api(google ? '/auth/google' : '/auth/register', { method: 'POST', body });
      } catch (err) {
        // On a weak connection the first try can create the account but lose the reply, so the retry
        // says the email is taken. If the password matches, that account is theirs: sign them in.
        if (err.status !== 409 || google) throw err;
        res = await api('/auth/login', { method: 'POST', body: { email: body.email, password: body.password } }).catch(() => { throw err; });
      }
      signIn(res);
      const next = params.get('next');
      if (google && res.created === false) return navigate(res.user.role === 'admin' ? '/admin' : '/dashboard');
      navigate(next?.startsWith('/') ? next : res.user.role === 'teacher' ? '/teach/new?welcome=1' : '/dashboard');
    } catch (err) {
      setError(err.message);
      if (google && err.status === 401) setGoogle(null); // expired: pick the Google account again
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
          {google ? (
            <div className="google-chosen">
              <span>Signing up with Google as <b>{google.email}</b></span>
              <button type="button" className="linklike" onClick={() => setGoogle(null)}>Use email instead</button>
            </div>
          ) : (
            <GoogleButton text="signup_with" onCredential={(credential) => { setError(''); setGoogle({ credential, ...googleProfile(credential) }); setForm((f) => ({ ...f, name: f.name || googleProfile(credential).name })); }}>
              <p className="or-line"><span>or fill in your details</span></p>
            </GoogleButton>
          )}
          <label>{role === 'student' ? 'Your full name' : 'Full name'}<input required autoComplete="name" value={form.name || ''} onChange={set('name')} /></label>
          {!google && <label>Email<input type="email" required autoComplete="email" onChange={set('email')} /></label>}
          <label>Phone{role === 'teacher' ? ' (we call you before approval)' : ''}<input type="tel" autoComplete="tel" required={role === 'teacher'} onChange={set('phone')} placeholder={role === 'teacher' ? 'e.g. 0977 123 456' : 'Used for mobile money'} /></label>
          {!google && (
            <>
              <label>Password<input type="password" required minLength={8} autoComplete="new-password" onChange={set('password')} /></label>
              <p className="hint">At least 8 characters.</p>
            </>
          )}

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
              <p className="hint">Set up your class straight after signing up. Families can see it once we've checked your NRC and had a short call with you; your qualification or proof of experience can follow. Nothing to pay to start: a one-off onboarding fee of {fees ? money(fees.teacherOnboardingFee, fees.currency) : 'ZMW 100'} is due only after your first student pays (see <Link to="/pricing">Fees</Link>).</p>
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
