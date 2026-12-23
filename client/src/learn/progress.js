// Stars and best scores for the Learning Lab, kept on this device.
const KEY = 'otzm_learn';

export function loadProgress() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}

/** Stars: 3 for 90%+, 2 for 60%+, 1 for taking part. Keeps the best result. */
export function starsFor(score, max) {
  const pct = max ? score / max : 0;
  return pct >= 0.9 ? 3 : pct >= 0.6 ? 2 : 1;
}

export function saveResult(activityId, score, max) {
  const all = loadProgress();
  const prev = all[activityId] || { best: 0, stars: 0, plays: 0 };
  const stars = starsFor(score, max);
  all[activityId] = { best: Math.max(prev.best, score), stars: Math.max(prev.stars, stars), plays: prev.plays + 1 };
  localStorage.setItem(KEY, JSON.stringify(all));
  return { stars, newBest: score > prev.best };
}

export const totalStars = (p = loadProgress()) => Object.values(p).reduce((n, a) => n + (a.stars || 0), 0);

export const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
export const rand = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
