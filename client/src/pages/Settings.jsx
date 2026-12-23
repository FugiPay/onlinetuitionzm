import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useApi } from '../useApi.js';

export default function Settings() {
  const { user, refresh } = useAuth();
  const [form, setForm] = useState({
    name: user.name, phone: user.phone || '', guardianName: user.guardianName || '',
    guardianPhone: user.guardianPhone || '', smsReminders: user.smsReminders !== false,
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
    <form className="card form narrow-card" onSubmit={save}>
      <h2 className="mt0">Profile and reminders</h2>
      <label>Full name<input required value={form.name} onChange={set('name')} /></label>
      <label>Phone<input type="tel" value={form.phone} onChange={set('phone')} placeholder="0977 123 456" /></label>
      {user.role === 'student' && (
        <div className="row">
          <label>Parent or guardian<input value={form.guardianName} onChange={set('guardianName')} /></label>
          <label>Guardian phone<input type="tel" value={form.guardianPhone} onChange={set('guardianPhone')} /></label>
        </div>
      )}
      <label className="check">
        <input type="checkbox" checked={form.smsReminders} onChange={set('smsReminders')} />
        Text me a reminder before each class
      </label>
      {user.role === 'student' && <p className="hint">Reminders go to the guardian's phone if it's set, otherwise to the student's phone.</p>}
      {family.data && (
        <div className="family-code">
          <span>Family code</span>
          <b>{family.data.code}</b>
          <small className="muted">Give this to your parent or guardian so they can follow your classes and pay for tutorials.
            {family.data.parents.length > 0 && ` Linked: ${family.data.parents.join(', ')}.`}</small>
        </div>
      )}
      {msg && <p className={msg === 'Saved' ? 'ok' : 'alert'}>{msg}</p>}
      <button className="btn btn-primary">Save</button>
    </form>
  );
}
