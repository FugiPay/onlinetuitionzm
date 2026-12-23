import { config } from '../config.js';

export const liveVideoEnabled = () => Boolean(config.daily.apiKey);

async function dailyRequest(path, options = {}) {
  const res = await fetch(`${config.daily.baseUrl}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${config.daily.apiKey}`, 'Content-Type': 'application/json', ...options.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body.info || body.error || `Video service error (${res.status})`);
    err.status = res.status === 404 ? 404 : 502;
    throw err;
  }
  return body;
}

export const roomNameFor = (tutorialId) => `otzm-${tutorialId}`;

/** One private room per tutorial, created on first use. */
export async function ensureRoom(tutorial) {
  const name = roomNameFor(tutorial._id);
  try {
    return await dailyRequest(`/rooms/${name}`);
  } catch (err) {
    if (err.status !== 404) throw err;
  }
  return dailyRequest('/rooms', {
    method: 'POST',
    body: JSON.stringify({
      name,
      privacy: 'private',
      properties: { enable_chat: true, enable_screenshare: true, enable_recording: 'cloud', start_video_off: true },
    }),
  });
}

/** A short-lived token that lets exactly this person into the room. */
export async function createToken({ roomName, user, isTeacher, minutes = 180 }) {
  const { token } = await dailyRequest('/meeting-tokens', {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        room_name: roomName,
        user_name: user.name,
        user_id: String(user._id),
        is_owner: isTeacher,
        enable_recording: isTeacher ? 'cloud' : undefined,
        exp: Math.floor(Date.now() / 1000) + minutes * 60,
        eject_at_token_exp: !isTeacher,
      },
    }),
  });
  return token;
}

export async function listRecordings(roomName) {
  const { data } = await dailyRequest(`/recordings?room_name=${encodeURIComponent(roomName)}&limit=50`);
  return (data || [])
    .filter((r) => r.status === 'finished')
    .map((r) => ({ id: r.id, startedAt: new Date(r.start_ts * 1000), durationSecs: r.duration }));
}

export async function recordingLink(recordingId) {
  const { download_link: url, expires } = await dailyRequest(`/recordings/${encodeURIComponent(recordingId)}/access-link?valid_for_secs=3600`);
  return { url, expires };
}
