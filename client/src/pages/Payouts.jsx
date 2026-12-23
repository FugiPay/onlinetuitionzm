import { useEffect, useState } from 'react';
import { api, money } from '../api.js';
import { useApi } from '../useApi.js';
import { useAuth } from '../auth.jsx';

export default function Payouts() {
  const { user, refresh } = useAuth();
  const account = useApi('/payouts/account');
  const earnings = useApi('/payouts/earnings');
  const [options, setOptions] = useState(null);
  const [form, setForm] = useState({ method: 'mobile_money', bankCode: '', accountNumber: '' });
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const payout = account.data?.payout;
  const showForm = editing || (account.data && !payout);

  useEffect(() => {
    if (showForm && !options) api('/payouts/banks').then(setOptions).catch((e) => setError(e.message));
  }, [showForm, options]);

  const isMomo = form.method === 'mobile_money';
  const providers = options ? (isMomo ? options.mobileMoney : options.banks) : null;

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/payouts/account', { method: 'PUT', body: { ...form, phone: form.phone ?? user.phone } });
      setEditing(false);
      account.reload();
      refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!account.data) return <p className="muted">Loading…</p>;
  const pct = account.data.commissionPercent;

  return (
    <div className="payouts">
      <section className="card">
        <div className="section-head">
          <h2 className="mt0">Where you get paid</h2>
          {payout && !editing && <button className="btn btn-outline btn-sm" onClick={() => setEditing(true)}>Change</button>}
        </div>
        <p className="muted">
          When a student pays for one of your tutorials, Flutterwave settles <b>{100 - pct}%</b> straight to your mobile money wallet or bank account
          on the regular settlement cycle. onlinetuitionzm keeps {pct}%. Flutterwave's own processing fees also apply.
        </p>
        {payout && !editing && (
          <div className="payout-summary">
            <span className="big-emoji" aria-hidden>{payout.method === 'mobile_money' ? '📱' : '🏦'}</span>
            <div>
              <b>{payout.bankName}</b>
              <div className="muted">{payout.method === 'mobile_money' ? 'Number' : 'Account'} ending {payout.accountLast4}{payout.accountName ? ` · ${payout.accountName}` : ''}</div>
            </div>
            <span className="status successful">Active</span>
          </div>
        )}
        {showForm && (
          <form className="form" onSubmit={save}>
            <div className="role-switch small-switch" role="tablist" aria-label="Payout method">
              {[['mobile_money', '📱', 'Mobile money'], ['bank', '🏦', 'Bank account']].map(([m, icon, label]) => (
                <button key={m} type="button" role="tab" aria-selected={form.method === m} className={form.method === m ? 'on' : ''}
                  onClick={() => setForm({ ...form, method: m, bankCode: '' })}>
                  {icon} <b>{label}</b>
                </button>
              ))}
            </div>
            <label>{isMomo ? 'Mobile money provider' : 'Bank'}
              <select required value={form.bankCode} onChange={(e) => setForm({ ...form, bankCode: e.target.value })}>
                <option value="" disabled>{providers ? 'Choose one' : 'Loading…'}</option>
                {providers?.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
              </select>
            </label>
            <label>{isMomo ? 'Mobile money number' : 'Account number'}
              <input required inputMode={isMomo ? 'tel' : 'numeric'} value={form.accountNumber}
                onChange={(e) => setForm({ ...form, accountNumber: e.target.value })}
                placeholder={isMomo ? 'e.g. 0977 123 456' : 'As shown on your bank statement'} />
            </label>
            <label>Contact phone
              <input type="tel" required value={form.phone ?? user.phone ?? ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </label>
            <p className="hint">Double-check the number. Your earnings are sent to exactly this account.</p>
            {error && <p className="alert">{error}</p>}
            <div className="row">
              <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save payout account'}</button>
              {editing && <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>Cancel</button>}
            </div>
          </form>
        )}
      </section>

      <section>
        <h2>Earnings</h2>
        {earnings.data && (
          <>
            <div className="stats">
              <div className="stat"><span>Students paid</span><b>{money(earnings.data.totals.gross, earnings.data.currency, { zeroIsFree: false })}</b></div>
              <div className="stat good"><span>Your share</span><b>{money(earnings.data.totals.teacher, earnings.data.currency, { zeroIsFree: false })}</b></div>
              <div className="stat"><span>onlinetuitionzm ({earnings.data.commissionPercent}%)</span><b>{money(earnings.data.totals.platform, earnings.data.currency, { zeroIsFree: false })}</b></div>
            </div>
            {earnings.data.payments.length ? (
              <table className="table">
                <thead><tr><th>Date</th><th>Student</th><th>Tutorial</th><th>Paid</th><th>Your share</th></tr></thead>
                <tbody>
                  {earnings.data.payments.map((p) => (
                    <tr key={p._id}>
                      <td>{new Date(p.paidAt).toLocaleDateString()}</td>
                      <td>{p.student}</td>
                      <td>{p.tutorial}</td>
                      <td>{money(p.amount, earnings.data.currency)}</td>
                      <td><b>{money(p.teacherAmount ?? 0, earnings.data.currency)}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="empty">No paid enrollments yet.</p>}
          </>
        )}
      </section>
    </div>
  );
}
