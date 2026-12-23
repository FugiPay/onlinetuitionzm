import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';

export default function PaymentComplete() {
  const [params] = useSearchParams();
  const { user, refresh } = useAuth();
  const [state, setState] = useState({ phase: 'checking' });
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const txRef = params.get('tx_ref');
    const transactionId = params.get('transaction_id');
    if (params.get('status') === 'cancelled' || !transactionId) {
      setState({ phase: 'failed', reason: 'The payment was cancelled or not completed.' });
      return;
    }
    api('/payments/confirm', { method: 'POST', body: { tx_ref: txRef, transaction_id: transactionId } })
      .then(async (r) => {
        if (r.ok) await refresh();
        setState({ phase: r.ok ? 'done' : 'failed', ...r });
      })
      .catch((e) => setState({ phase: 'failed', reason: e.message }));
  }, [params, refresh]);

  return (
    <div className="page container narrow center">
      {state.phase === 'checking' && (<><div className="spinner" /><h1>Confirming your payment…</h1></>)}
      {state.phase === 'done' && (
        <div className="card">
          <div className="big-emoji">🎉</div>
          <h1>Payment received</h1>
          {state.purpose === 'teacher_onboarding' ? (
            <>
              {user?.teacherStatus === 'active' ? (
                <p>Your teacher account is active. Set up where you'd like to be paid, then create your first tutorial.</p>
              ) : (
                <p>Thanks! We'll review your teacher profile shortly. Meanwhile, set up where you'd like to be paid.</p>
              )}
              <Link className="btn btn-primary" to="/dashboard/payouts">Set up payouts</Link>
            </>
          ) : (
            <>
              <p>You're enrolled. Your class link and study videos are now unlocked.</p>
              <Link className="btn btn-primary" to={`/tutorials/${state.tutorialId}`}>Go to my tutorial</Link>
            </>
          )}
        </div>
      )}
      {state.phase === 'failed' && (
        <div className="card">
          <div className="big-emoji">😕</div>
          <h1>Payment not completed</h1>
          <p className="muted">{state.reason}</p>
          <Link className="btn btn-outline" to="/dashboard">Back to my space</Link>
        </div>
      )}
    </div>
  );
}
