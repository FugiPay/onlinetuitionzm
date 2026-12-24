import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import GoogleButton from '../components/GoogleButton.jsx';

export default function Login() {
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [noAccount, setNoAccount] = useState(false);
  const { signIn } = useAuth();
  const navigate = useNavigate();

  async function submit(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await api('/auth/login', { method: 'POST', body: form });
      signIn(res);
      navigate(res.user.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      setError(err.message);
    }
  }

  async function google(credential) {
    setError('');
    try {
      const res = await api('/auth/google', { method: 'POST', body: { credential } });
      signIn(res);
      navigate(res.user.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      setError(err.message);
      if (err.status === 404) setNoAccount(true);
    }
  }

  return (
    <div className="page container narrow">
      <h1>Welcome back</h1>
      <form className="card form" onSubmit={submit}>
        <GoogleButton text="signin_with" onCredential={google}><p className="or-line"><span>or use your email</span></p></GoogleButton>
        <label>Email<input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        <label>Password<input type="password" required autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
        <p className="hint right"><Link to="/forgot-password">Forgot your password?</Link></p>
        {error && <p className="alert">{error}{noAccount && <> <Link to="/join">Create an account →</Link></>}</p>}
        <button className="btn btn-primary btn-lg block">Sign in</button>
        <p className="muted small center">New here? <Link to="/join">Create an account</Link></p>
      </form>
    </div>
  );
}
