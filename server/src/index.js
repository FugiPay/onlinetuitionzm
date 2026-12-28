import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import authRoutes from './routes/auth.js';
import tutorialRoutes from './routes/tutorials.js';
import meRoutes from './routes/me.js';
import paymentRoutes from './routes/payments.js';
import metaRoutes from './routes/meta.js';
import payoutRoutes from './routes/payouts.js';
import adminRoutes from './routes/admin.js';
import liveRoutes from './routes/live.js';
import familyRoutes from './routes/family.js';
import testRoutes from './routes/tests.js';
import reviewRoutes from './routes/reviews.js';
import announcementRoutes, { adminAnnouncements } from './routes/announcements.js';
import messageRoutes from './routes/messages.js';
import teacherDocRoutes from './routes/teacherDocs.js';
import operatorRoutes from './routes/operator.js';
import { startReminderLoop } from './services/reminders.js';
import { liveVideoEnabled } from './services/daily.js';
import { migrateBilling, migrateStartNow, migrateTeacherOrder } from './migrations.js';
import { backfillFeePaid } from './services/teacherFee.js';

const app = express();
app.set('trust proxy', 1);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        scriptSrc: ["'self'", 'https://accounts.google.com/gsi/client'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://accounts.google.com/gsi/style'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        frameSrc: ["'self'", 'https://*.daily.co', 'https://accounts.google.com/gsi/'],
        connectSrc: ["'self'", 'https://*.daily.co', 'wss://*.daily.co', 'https://accounts.google.com/gsi/'],
        mediaSrc: ["'self'", 'blob:', 'https:'],
      },
    },
  })
);
// maxAge lets browsers skip the extra permission check before each request for 2 hours,
// which matters on slow mobile data
app.use(cors({ origin: [config.clientUrl, ...config.corsOrigins], maxAge: 7200 }));
app.use(express.json({ limit: '1mb' }));

// Which optional services are switched on, so the site only promises what works
app.get('/api/features', (_req, res) => res.json({ sms: config.sms.provider !== 'log', video: liveVideoEnabled(), googleClientId: config.google.clientId || null }));
app.get('/api/health', (_req, res) => res.json({ ok: mongoose.connection.readyState === 1, db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected', paymentsMock: config.paymentsMock }));
app.use('/api/announcements', announcementRoutes);
app.use('/api/admin/announcements', adminAnnouncements);
app.use('/api/messages', messageRoutes);
app.use('/api/teacher-docs', teacherDocRoutes);
app.use('/api/operator', operatorRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/tutorials', tutorialRoutes);
app.use('/api/me', meRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/payouts', payoutRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/live', liveRoutes);
app.use('/api/family', familyRoutes);
app.use('/api/tests', testRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api', metaRoutes);

// In production, serve the built React app from ../client/dist
const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.use((_req, res) => res.status(404).json({ message: 'Not found' }));
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  let status = err.status || 500;
  let message = err.message;
  if (err.name === 'ValidationError' || err.name === 'CastError') status = 400;
  if (err.name === 'ValidationError') message = Object.values(err.errors).map((e) => e.message).join('. ');
  if (err.code === 11000) { status = 409; message = 'Already exists'; }
  if (status >= 500) { console.error(err); if (!err.status) message = 'Something went wrong'; }
  res.status(status).json({ message });
});

try {
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 8000 });
} catch (err) {
  console.error(`\nCould not connect to MongoDB at ${config.mongoUri.replace(/\/\/[^@]*@/, '//***@')}\n` +
    `  ${err.message}\n` +
    '  Is MongoDB running? Start it locally (e.g. "brew services start mongodb-community") or put a MongoDB Atlas connection string in MONGO_URI.\n');
  process.exit(1);
}
await migrateBilling();
await migrateTeacherOrder();
await migrateStartNow();
await backfillFeePaid();
if (process.env.DISABLE_REMINDERS !== 'true') startReminderLoop();
const server = app.listen(config.port, () => {
  console.log('MongoDB connected');
  console.log(`onlinetuitionzm API on :${config.port}${config.paymentsMock ? ' (MOCK PAYMENTS)' : ''}`);
});
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\nPort ${config.port} is already in use by another program. Set a different PORT in server/.env (and restart "npm run dev").` +
      (config.port === 5000 ? '\nOn macOS, port 5000 is used by AirPlay Receiver.' : '') + '\n');
    process.exit(1);
  }
  throw err;
});
