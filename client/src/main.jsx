import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './auth.jsx';
import App from './App.jsx';
import './styles.css';

// Open the connection to the API server early, while the page is still loading
if (import.meta.env.VITE_API_URL) {
  const link = document.createElement('link');
  link.rel = 'preconnect';
  link.href = new URL(import.meta.env.VITE_API_URL).origin;
  link.crossOrigin = 'anonymous';
  document.head.appendChild(link);
}

// Remember which invite brought this visitor (?from=code), for sign-up counts by source
try {
  const from = new URLSearchParams(window.location.search).get('from');
  if (from && /^[a-z0-9_-]{1,40}$/i.test(from)) localStorage.setItem('otzm_from', JSON.stringify({ code: from.toLowerCase(), at: Date.now() }));
} catch { /* private mode */ }

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
