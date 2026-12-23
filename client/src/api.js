const BASE = (import.meta.env.VITE_API_URL || '') + '/api';

export async function api(path, { method = 'GET', body } = {}) {
  const token = localStorage.getItem('otzm_token');
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Object.assign(new Error("Can't reach the onlinetuitionzm server. Check your internet connection, or that the API is running."), { status: 0 });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const fallback = res.status >= 500
      ? `The server had a problem (error ${res.status}). Check the API terminal for details.`
      : `Request failed (error ${res.status})`;
    const err = new Error(data.message || fallback);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function money(amount, currency, { zeroIsFree = true } = {}) {
  if (amount === 0 && zeroIsFree) return 'Free';
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);
  } catch {
    return `${currency} ${amount}`;
  }
}

export const shortDate = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const termDates = (t) => (t.startDate && t.endDate ? `${shortDate(t.startDate)} – ${shortDate(t.endDate)}` : '');
export const priceLabel = (t) => `${money(t.price, t.currency)}${t.price > 0 ? (t.billing === 'term' ? ' / course' : ' / month') : ''}`;

export function endTime(start, mins) {
  const [h, m] = start.split(':').map(Number);
  const t = h * 60 + m + mins;
  return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}
