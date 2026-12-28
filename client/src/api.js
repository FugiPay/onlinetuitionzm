export const BASE = (import.meta.env.VITE_API_URL || '') + '/api';

export const OFFLINE_MESSAGE = "We couldn't connect to onlinetuitionzm. This usually means the mobile data signal is weak. What you typed is still here, so please try again in a moment, or switch to Wi-Fi.";

// Requests that are safe to send again if the connection drops: reading, and signing in or up
// (a repeated sign-up finds the account the first try made, see Join.jsx).
const RETRY_SAFE = /^\/auth\/(login|register|google|me)$/;
const TIMEOUT_MS = 40000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchOnce(url, init) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  const token = localStorage.getItem('otzm_token');
  const init = {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  };
  const retries = method === 'GET' || RETRY_SAFE.test(path) ? 2 : 0;
  let res;
  for (let attempt = 0; ; attempt++) {
    try {
      res = await fetchOnce(BASE + path, init);
      break;
    } catch {
      if (attempt >= retries) throw Object.assign(new Error(OFFLINE_MESSAGE), { status: 0 });
      await wait(1500 * (attempt + 1));
    }
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const fallback = res.status >= 500
      ? `Something went wrong on our side (error ${res.status}). Please try again in a moment.`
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
