import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';

/** "Stop these reminder emails" link from a reminder email; works without signing in */
export default function Unsubscribe() {
  const [params] = useSearchParams();
  const [state, setState] = useState('working');
  useEffect(() => {
    api('/auth/unsubscribe-reminders', { method: 'POST', body: { u: params.get('u'), t: params.get('t') } })
      .then(() => setState('done'))
      .catch((e) => setState(e.message));
  }, [params]);
  return (
    <div className="page container narrow">
      <h1>Reminder emails</h1>
      {state === 'working' && <p className="muted">One moment…</p>}
      {state === 'done' && <p>Done. We won't send you any more reminder emails. You'll still get emails about your account, payments and messages. You can turn reminders back on in <Link to="/dashboard/settings">Settings</Link>.</p>}
      {state !== 'working' && state !== 'done' && <p className="alert">{state}</p>}
    </div>
  );
}
