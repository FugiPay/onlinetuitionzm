import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';

const GRADES = Array.from({ length: 12 }, (_, i) => `Grade ${i + 1}`);

export default function Join() {
  const [params] = useSearchParams();
  const [role, setRole] = useState(['teacher', 'parent'].includes(params.get('role')) ? params.get('role') : 'student');
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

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
    <div className="page container narrow">
      <h1>Join onlinetuitionzm</h1>
      <div className="role-switch" role="tablist">
        <button type="button" role="tab" aria-selected={role === 'student'} className={role === 'student' ? 'on' : ''} onClick={() => setRole('student')}>
          🎒 <b>Student</b><small>Join tutorials</small>
        </button>
        <button type="button" role="tab" aria-selected={role === 'parent'} className={role === 'parent' ? 'on' : ''} onClick={() => setRole('parent')}>
          👪 <b>Parent</b><small>Follow and pay</small>
        </button>
        <button type="button" role="tab" aria-selected={role === 'teacher'} className={role === 'teacher' ? 'on' : ''} onClick={() => setRole('teacher')}>
          🍎 <b>Teacher</b><small>Host tutorials</small>
        </button>
      </div>
      <form className="card form" onSubmit={submit}>
        <label>Full name<input required onChange={set('name')} /></label>
        <label>Email<input type="email" required onChange={set('email')} /></label>
        <label>Phone<input type="tel" onChange={set('phone')} placeholder="Used for mobile money" /></label>
        <label>Password<input type="password" required minLength={8} autoComplete="new-password" onChange={set('password')} /></label>
        <p className="hint">At least 8 characters.</p>
        {role === 'student' ? (
          <>
            <label>Grade
              <select required defaultValue="" onChange={set('gradeLevel')}>
                <option value="" disabled>Choose grade</option>
                {GRADES.map((g) => <option key={g}>{g}</option>)}
              </select>
            </label>
            <div className="row">
              <label>Parent or guardian's name<input required onChange={set('guardianName')} /></label>
              <label>Guardian's phone<input type="tel" required onChange={set('guardianPhone')} /></label>
            </div>
            <label className="check consent">
              <input type="checkbox" required checked={!!form.guardianConsent} onChange={(e) => setForm({ ...form, guardianConsent: e.target.checked })} />
              <span>My parent or guardian named above knows about this account and agrees to me using onlinetuitionzm, including live video classes.</span>
            </label>
          </>
        ) : role === 'parent' ? (
          <p className="hint">After signing up, link your child with the family code from their account.</p>
        ) : (
          <>
            <label>Subjects you teach<input placeholder="Mathematics, Science" onChange={set('subjects')} /></label>
            <label>Short bio<textarea rows={3} onChange={set('bio')} /></label>
            <p className="hint">After signing up you'll pay a small one-off onboarding fee to start hosting tutorials.</p>
          </>
        )}
        <label className="check consent">
          <input type="checkbox" required checked={!!form.acceptTerms} onChange={(e) => setForm({ ...form, acceptTerms: e.target.checked })} />
          <span>I agree to the <Link to="/terms" target="_blank">Terms of Use</Link> and have read the <Link to="/privacy" target="_blank">Privacy Policy</Link>.</span>
        </label>
        {error && <p className="alert">{error}</p>}
        <button className="btn btn-primary btn-lg block" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
        <p className="muted small center">Already have an account? <Link to="/login">Sign in</Link></p>
      </form>
    </div>
  );
}
