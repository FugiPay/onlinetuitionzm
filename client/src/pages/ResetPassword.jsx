import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [state, setState] = useState({ checking: true, email: '', invalid: '' });
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { signIn } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!token) return setState({ checking: false, invalid: 'This reset link is incomplete. Please copy the whole link from the email.' });
    api(`/auth/reset-password/${encodeURIComponent(token)}`)
      .then((r) => setState({ checking: false, email: r.email }))
      .catch((err) => setState({ checking: false, invalid: err.message }));
  }, [token]);

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (password !== confirm) return setError("The two passwords don't match");
    setBusy(true);
    try {
      const res = await api('/auth/reset-password', { method: 'POST', body: { token, password } });
      signIn(res);
      navigate(res.user.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return (
    <div className="page container narrow">
      <h1>Choose a new password</h1>
      {state.checking && <p className="muted">Checking your link…</p>}
      {state.invalid && (
        <div className="card form">
          <p className="alert mt0">{state.invalid}</p>
          <Link className="btn btn-primary" to="/forgot-password">Send me a new link</Link>
        </div>
      )}
      {!state.checking && !state.invalid && (
        <form className="card form" onSubmit={submit}>
          {state.email && <p className="muted mt0">For <b>{state.email}</b></p>}
          <label>New password<input type="password" required minLength={8} autoFocus autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <label>Type it again<input type="password" required minLength={8} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>
          <p className="hint">At least 8 characters. You'll be signed out on your other devices.</p>
          {error && <p className="alert">{error}</p>}
          <button className="btn btn-primary btn-lg block" disabled={busy}>{busy ? 'Saving…' : 'Save and sign in'}</button>
        </form>
      )}
    </div>
  );
}
