import { useEffect, useRef, useState } from 'react';
import { BASE } from '../api.js';
import { useApi } from '../useApi.js';

// Photos are shrunk on the phone before upload (smaller, faster on mobile data). PDFs go as they are.
async function shrink(file) {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  try {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1800 / Math.max(img.width, img.height));
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * scale), height: Math.round(img.height * scale) });
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}

async function upload(kind, file) {
  const res = await fetch(`${BASE}/teacher-docs/mine?kind=${kind}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${localStorage.getItem('otzm_token')}`, 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) },
    body: file,
  }).catch(() => null);
  if (!res) throw new Error("We couldn't connect. Please check your signal and try again.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Upload failed (error ${res.status})`);
  return data.document;
}

const SLOTS = [
  ['nrc', 'Your NRC (needed before your class goes live)', 'A clear photo of the front and back of your National Registration Card.'],
  ['qualification', 'A qualification (can follow later)', 'Your teaching certificate, diploma or degree.'],
  ['experience', 'Or proof of experience (can follow later)', 'If you have no qualification: a letter from a school, or a reference, showing your teaching experience.'],
];

/** Lets a teacher upload their NRC and a qualification or proof of experience. */
export default function TeacherDocs({ compact = false, quiet = false, onStatus, onNrc }) {
  const { data, reload } = useApi('/teacher-docs/mine');
  const ready = Boolean(data && data.documents.some((d) => d.kind === 'nrc') && data.documents.some((d) => d.kind === 'qualification' || d.kind === 'experience'));
  const nrc = Boolean(data && data.documents.some((d) => d.kind === 'nrc'));
  useEffect(() => { if (data) onStatus?.(ready); }, [data, ready, onStatus]);
  useEffect(() => { if (data) onNrc?.(nrc); }, [data, nrc, onNrc]);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const inputs = useRef({});
  if (!data) return null;
  const has = (k) => data.documents.some((d) => d.kind === k);
  const complete = has('nrc') && (has('qualification') || has('experience'));

  async function pick(kind, e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErr(''); setBusy(kind);
    try { await upload(kind, await shrink(file)); reload(); } catch (e2) { setErr(e2.message); } finally { setBusy(''); }
  }
  async function remove(d) {
    if (!window.confirm(`Remove ${d.fileName}?`)) return;
    await fetch(`${BASE}/teacher-docs/mine/${d._id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${localStorage.getItem('otzm_token')}` } });
    reload();
  }

  if (quiet && (complete || data.checksDone)) return null;
  const body = (
    <>
      <p className="small muted">Only the onlinetuitionzm team can see these. They're stored privately and deleted 90 days after our check. Photos or PDFs up to 4 MB.</p>
      <div className="doc-slots">
        {SLOTS.map(([kind, title, hint]) => {
          const docs = data.documents.filter((d) => d.kind === kind);
          return (
            <div key={kind} className={`doc-slot ${docs.length ? 'done' : ''}`}>
              <b>{docs.length ? '✓ ' : ''}{title}</b>
              <span className="small muted">{hint}</span>
              {docs.map((d) => <span key={d._id} className="small doc-file">📄 {d.fileName} <button type="button" className="linklike" onClick={() => remove(d)}>remove</button></span>)}
              <input ref={(el) => (inputs.current[kind] = el)} type="file" accept="image/*,application/pdf" hidden onChange={(e) => pick(kind, e)} />
              <button type="button" className="btn btn-outline btn-sm" disabled={!!busy} onClick={() => inputs.current[kind]?.click()}>
                {busy === kind ? 'Uploading…' : docs.length ? 'Add another' : 'Choose file or take photo'}
              </button>
            </div>
          );
        })}
      </div>
      {err && <p className="alert">{err}</p>}
    </>
  );
  if (quiet) {
    return (
      <details className="teacher-docs quiet card">
        <summary><b>Documents:</b> please send your qualification or proof of experience when you can</summary>
        {body}
      </details>
    );
  }
  return (
    <div className={`teacher-docs ${compact ? 'compact' : ''}`}>
      {!compact && <h3 className="mt0">{complete ? '✓ Your documents are in' : 'Upload your documents'}</h3>}
      {body}
    </div>
  );
}
