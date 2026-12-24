import { useEffect, useRef, useState } from 'react';
import { useFeatures } from '../features.js';

// Google's sign-in button (Google Identity Services). Shows nothing until the
// server has a Google client ID, so the site works the same without it.
let scriptPromise;
function loadGoogle() {
  scriptPromise ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve(window.google);
    s.onerror = () => { scriptPromise = null; reject(new Error('Google sign-in could not load')); };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

/** text: 'signup_with' | 'signin_with' | 'continue_with'. onCredential gets Google's ID token. */
export default function GoogleButton({ text = 'continue_with', onCredential, children }) {
  const { googleClientId } = useFeatures();
  const box = useRef(null);
  const handler = useRef(onCredential);
  handler.current = onCredential;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!googleClientId) return;
    let alive = true;
    loadGoogle().then((google) => {
      if (!alive || !box.current) return;
      google.accounts.id.initialize({
        client_id: googleClientId,
        callback: (res) => handler.current?.(res.credential),
        ux_mode: 'popup',
        context: text === 'signup_with' ? 'signup' : 'signin',
      });
      google.accounts.id.renderButton(box.current, {
        type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text,
        width: Math.min(box.current.offsetWidth || 320, 400),
      });
    }).catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [googleClientId, text]);

  if (!googleClientId || failed) return null;
  return (
    <div className="google-signin">
      <div ref={box} className="google-btn" />
      {children}
    </div>
  );
}
