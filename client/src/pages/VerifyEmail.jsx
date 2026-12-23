import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [state, setState] = useState({ busy: true });
  const { user, refresh } = useAuth();
  const once = useRef(false);

  useEffect(() => {
    if (once.current) return; // the link works once, so don't send it twice
    once.current = true;
    if (!token) return setState({ error: 'This confirmation link is incomplete. Please copy the whole link from the email.' });
    api('/auth/verify-email', { method: 'POST', body: { token } })
      .then((r) => { setState({ done: r.email }); refresh(); })
      .catch((err) => setState({ error: err.message }));
  }, [token, refresh]);

  return (
    <div className="page container narrow">
      <h1>Confirm your email</h1>
      <div className="card form">
        {state.busy && <p className="muted mt0">Confirming…</p>}
        {state.done && (
          <>
            <p className="mt0"><b>Thank you!</b> {state.done} is confirmed. 🎉</p>
            <Link className="btn btn-primary" to={user ? '/dashboard' : '/login'}>{user ? 'Go to My space' : 'Sign in'}</Link>
          </>
        )}
        {state.error && (
          <>
            <p className="alert mt0">{state.error}</p>
            <Link className="btn btn-outline" to={user ? '/dashboard' : '/login'}>{user ? 'Go to My space' : 'Sign in'}</Link>
          </>
        )}
      </div>
    </div>
  );
}
