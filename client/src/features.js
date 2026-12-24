import { useEffect, useState } from 'react';
import { api } from './api.js';

// Optional services (SMS reminders, in-site video). Until the server says a
// service is on, treat it as off so the site never promises what isn't there.
let cache = null;
let pending = null;

export function useFeatures() {
  const [features, setFeatures] = useState(cache || { sms: false, video: false, googleClientId: null });
  useEffect(() => {
    if (cache) return;
    pending ||= api('/features').then((f) => (cache = { sms: !!f.sms, video: !!f.video, googleClientId: f.googleClientId || null })).catch(() => null);
    let alive = true;
    pending.then((f) => { if (alive && f) setFeatures(f); });
    return () => { alive = false; };
  }, []);
  return features;
}
