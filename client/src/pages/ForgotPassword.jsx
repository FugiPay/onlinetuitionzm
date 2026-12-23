import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';

export default function ForgotPassword() {
  const [identifier, setIdentifier] = useState('');
  const [sent, setSent] = useState(null); // 'email' | 'sms'
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { signIn } = useAuth();
  const navigate = useNavigate();

  async function request(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const res = await api('/auth/forgot-password', { method: 'POST', body: { identifier: identifier.trim() } });
      setSent(res.channel);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function reset(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const res = await api('/auth/reset-password', { method: 'POST', body: { phone: identifier.trim(), code: code.trim(), password } });
      signIn(res);
      navigate(res.user.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return (
    <div className="page container narrow">
      <h1>Forgot your password?</h1>
      {!sent && (
        <form className="card form" onSubmit={request}>
          <p className="muted mt0">Enter the email address or phone number on your account. We'll send you a link or a code to choose a new password.</p>
          <label>Email or phone<input required autoFocus value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="you@example.com or 0977 123 456" /></label>
          {error && <p className="alert">{error}</p>}
          <button className="btn btn-primary btn-lg block" disabled={busy}>{busy ? 'Sending…' : 'Send me a reset'}</button>
          <p className="muted small center"><Link to="/login">Back to sign in</Link></p>
        </form>
      )}
      {sent === 'email' && (
        <div className="card form">
          <p className="mt0"><b>Check your email.</b> If an account uses <b>{identifier}</b>, we've sent it a link to choose a new password. The link works for 60 minutes.</p>
          <p className="muted small">Nothing arrived after a few minutes? Check your spam folder, try your phone number instead, or contact us on hello@fugipay.com.</p>
          <button className="btn btn-outline" onClick={() => { setSent(null); setError(''); }}>Try again</button>
        </div>
      )}
      {sent === 'sms' && (
        <form className="card form" onSubmit={reset}>
          <p className="mt0"><b>Check your phone.</b> If an account uses <b>{identifier}</b>, we've texted it a 6-digit code. It works for 15 minutes.</p>
          <label>Code from the SMS<input required inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></label>
          <label>New password<input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <p className="hint">At least 8 characters.</p>
          {error && <p className="alert">{error}</p>}
          <button className="btn btn-primary btn-lg block" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setSent(null); setCode(''); setError(''); }}>Didn't get a code? Start again</button>
        </form>
      )}
    </div>
  );
}
