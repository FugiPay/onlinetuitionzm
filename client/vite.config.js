import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { sharePages } from './share-pages.js';

import fs from 'node:fs';

// Use the same port as the API (PORT in server/.env), default 5050.
// (Port 5000 is taken by AirPlay Receiver on macOS, which answers every request with 403.)
function apiPort() {
  try {
    const m = fs.readFileSync(new URL('../server/.env', import.meta.url), 'utf8').match(/^PORT=(\d+)/m);
    if (m) return m[1];
  } catch { /* no server/.env yet */ }
  return '5050';
}
const API = process.env.VITE_API_PROXY || `http://localhost:${apiPort()}`;

export default defineConfig({
  plugins: [react(), sharePages()],
  server: {
    proxy: {
      '/api': {
        target: API,
        configure: (proxy) => {
          // When the API isn't running, answer with a clear message instead of a blank 500
          proxy.on('error', (err, _req, res) => {
            if (res.headersSent) return;
            res.writeHead(503, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              message: `Can't reach the onlinetuitionzm API at ${API} (${err.code || err.message}). Start it with "npm run dev:server" in another terminal.`,
              code: 'API_UNREACHABLE',
            }));
          });
        },
      },
    },
  },
});
