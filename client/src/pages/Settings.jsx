import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useFeatures } from '../features.js';
import { useApi } from '../useApi.js';

function AccountChecks() {
  const { user, checks, refresh } = useAuth();
  const [code, setCode] = useState('');
  const [step, setStep] = useState('');
  const [msg, setMsg] = useState('');
  if (!checks.email && !checks.sms) return null;
  async function run(fn) {
    setMsg('');
    try { await fn(); } catch (err) { setMsg(err.message); }
  }
  return (
    <div className="card form narrow-card">
      <h2 className="mt0">Account checks</h2>
      {checks.email && (
        <p className="check-line">
          <span>📧 Email <b>{user.email}</b></span>
          {user.emailVerifiedAt ? <span className="ok">Confirmed ✓</span>
            : <button className="btn btn-ghost btn-sm" onClick={() => run(async () => { await api('/auth/verify-email/resend', { method: 'POST' }); setMsg('Link sent. Check your inbox.'); })}>Send confirmation link</button>}
        </p>
      )}
      {checks.sms && user.phone && (
        <>
          <p className="check-line">
            <span>📱 Phone <b>{user.phone}</b></span>
            {user.phoneVerifiedAt ? <span className="ok">Confirmed ✓</span>
              : <button className="btn btn-ghost btn-sm" onClick={() => run(async () => { await api('/auth/verify-phone/send', { method: 'POST' }); setStep('code'); })}>Text me a code</button>}
          </p>
          {step === 'code' && !user.phoneVerifiedAt && (
            <div className="row tight">
              <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label="Code from the SMS" />
              <button className="btn btn-primary btn-sm" onClick={() => run(async () => { await api('/auth/verify-phone', { method: 'POST', body: { code } }); await refresh(); setStep(''); setMsg('Phone confirmed.'); })}>Confirm</button>
            </div>
          )}
        </>
      )}
      {msg && <p className={/confirmed|sent/i.test(msg) ? 'ok' : 'alert'}>{msg}</p>}
    </div>
  );
}

function ChangePassword() {
  const { signIn } = useAuth();
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [msg, setMsg] = useState({ ok: '', error: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    if (f.newPassword !== f.confirm) return setMsg({ error: "The two new passwords don't match" });
    setBusy(true); setMsg({});
    try {
      const res = await api('/auth/change-password', { method: 'POST', body: { currentPassword: f.currentPassword, newPassword: f.newPassword } });
      signIn(res);
      setF({ currentPassword: '', newPassword: '', confirm: '' });
      setMsg({ ok: 'Password changed. Your other devices have been signed out.' });
    } catch (err) { setMsg({ error: err.message }); } finally { setBusy(false); }
  }

  return (
    <form className="card form narrow-card" onSubmit={submit}>
      <h2 className="mt0">Change password</h2>
      <label>Current password<input type="password" required autoComplete="current-password" value={f.currentPassword} onChange={set('currentPassword')} /></label>
      <div className="row">
        <label>New password<input type="password" required minLength={8} autoComplete="new-password" value={f.newPassword} onChange={set('newPassword')} /></label>
        <label>Type it again<input type="password" required minLength={8} autoComplete="new-password" value={f.confirm} onChange={set('confirm')} /></label>
      </div>
      <p className="hint">At least 8 characters.</p>
      {msg.ok && <p className="ok">{msg.ok}</p>}
      {msg.error && <p className="alert">{msg.error}</p>}
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
    </form>
  );
}

export default function Settings() {
  const features = useFeatures();
  const { user, refresh } = useAuth();
  const [form, setForm] = useState({
    name: user.name, phone: user.phone || '', guardianName: user.guardianName || '',
    guardianPhone: user.guardianPhone || '', smsReminders: user.smsReminders !== false, emailOnMessage: user.emailOnMessage !== false, emailReminders: user.emailReminders !== false,
  });
  const [msg, setMsg] = useState('');
  const family = useApi(user.role === 'student' ? '/family/link-code' : null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function save(e) {
    e.preventDefault();
    setMsg('');
    try {
      await api('/auth/me', { method: 'PATCH', body: form });
      await refresh();
      setMsg('Saved');
    } catch (err) {
      setMsg(err.message);
    }
  }

  return (
    <div className="settings-stack">
    <form className="card form narrow-card" onSubmit={save}>
      <h2 className="mt0">{features.sms ? 'Profile and reminders' : 'Profile'}</h2>
      <label>Full name<input required value={form.name} onChange={set('name')} /></label>
      <label>Phone<input type="tel" value={form.phone} onChange={set('phone')} placeholder="0977 123 456" /></label>
      {user.role === 'student' && (
        <div className="row">
          <label>Parent or guardian<input value={form.guardianName} onChange={set('guardianName')} /></label>
          <label>Guardian phone<input type="tel" value={form.guardianPhone} onChange={set('guardianPhone')} /></label>
        </div>
      )}
      {features.sms && (
        <>
          <label className="check">
            <input type="checkbox" checked={form.smsReminders} onChange={set('smsReminders')} />
            Text me a reminder before each class
          </label>
          {user.role === 'student' && <p className="hint">Reminders go to the guardian's phone if it's set, otherwise to the student's phone.</p>}
        </>
      )}
      <label className="check">
        <input type="checkbox" checked={form.emailOnMessage} onChange={set('emailOnMessage')} />
        Email me when I get a new message
      </label>
      {user.role === 'teacher' && (
        <label className="check">
          <input type="checkbox" checked={form.emailReminders} onChange={set('emailReminders')} />
          Email me reminders about unfinished steps (documents, payout account, first tuition)
        </label>
      )}
      {family.data && (
        <div className="family-code">
          <span>Family code</span>
          <b>{family.data.code}</b>
          <small className="muted">Give this to your parent or guardian so they can follow your classes and pay for tuitions.
            {family.data.parents.length > 0 && ` Linked: ${family.data.parents.join(', ')}.`}</small>
        </div>
      )}
      {msg && <p className={msg === 'Saved' ? 'ok' : 'alert'}>{msg}</p>}
      <button className="btn btn-primary">Save</button>
    </form>
    <AccountChecks />
    <ChangePassword />
    </div>
  );
}
