require('dotenv').config();

if (!process.env.JWT_SECRET) {
    console.error('FATAL: JWT_SECRET is not set. Add it to the environment (Render → Environment) before starting.');
    process.exit(1);
}

const express=require('express');
const cors=require('cors');
const compression=require('compression');
const rateLimit = require('express-rate-limit');
const mongoose=require('mongoose');
const connectDB=require('./config/db');
const requestId = require('./utils/requestId');
const { buildCorsOptions } = require('./utils/cors');

const authRoutes=require('./routes/auth.routes');
const quizRoutes=require('./routes/quiz.routes');
const contentRoutes=require('./routes/content.routes');
const userRoutes=require('./routes/user.routes');
const progressRoutes=require('./routes/progress.routes');
const dailyChallengeRoutes=require('./routes/dailyChallenge.routes');
const notificationRoutes=require('./routes/notification.routes');
const feedbackRoutes=require('./routes/feedback.routes');
const bookmarkRoutes=require('./routes/bookmark.routes');
const testResultRoutes=require('./routes/testResult.routes');
const { runDailyChallengeReminderSweep } = require('./jobs/dailyChallengeReminderJob');
const { runPushOutboxSweep, runPushReceiptSweep } = require('./services/notification.service');

const app=express();
connectDB();

app.set('trust proxy', 1);

app.use(requestId);
app.use(compression());
app.use(cors(buildCorsOptions()));
app.use(express.json());

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5000,
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

app.get('/api/test', (_req, res) => {
  res.json({ status: 'ok' });
});

// Reports whether the database is reachable (503 if not), so an uptime monitor can both detect an outage and keep
// the free-tier host awake by pinging this URL every few minutes.
app.get('/api/health', (_req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.status(dbReady ? 200 : 503).json({
    status: dbReady ? 'OK' : 'DEGRADED',
    database: dbReady ? 'connected' : 'disconnected',
    uptimeSeconds: Math.round(process.uptime())
  });
});

app.use('/api/auth',authRoutes);
app.use('/api/quiz',quizRoutes);
app.use('/api/content',contentRoutes);
app.use('/api/progress',progressRoutes);
app.use('/api/user',userRoutes);
app.use('/api/daily-challenge',dailyChallengeRoutes);
app.use('/api/notifications',notificationRoutes);
app.use('/api/feedback',feedbackRoutes);
app.use('/api/bookmarks',bookmarkRoutes);
app.use('/api/test-results',testResultRoutes);
app.use('/api/internal',require('./routes/internal.routes'));

// Anything that slips past a controller's own try/catch ends here instead of leaking a stack trace.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'Request is too large.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON in request body.' });
  console.error(`[${req.id}] Unhandled error:`, err);
  res.status(500).json({ message: 'Server error' });
});

const REMINDER_SWEEP_INTERVAL_MS = 15 * 60 * 1000;
let reminderSweepRunning = false;

function scheduleDailyChallengeReminderSweep() {
  if (reminderSweepRunning) return;
  reminderSweepRunning = true;
  runDailyChallengeReminderSweep()
    .catch((err) => console.error('[dailyChallengeReminderJob] sweep error:', err.message))
    .finally(() => {
      reminderSweepRunning = false;
    });
}

setInterval(scheduleDailyChallengeReminderSweep, REMINDER_SWEEP_INTERVAL_MS);
scheduleDailyChallengeReminderSweep();

function runExclusive(name, intervalMs, task) {
  let running = false;
  const tick = () => {
    if (running) return;
    running = true;
    task()
      .catch((err) => console.error(`[${name}] sweep error:`, err.message))
      .finally(() => {
        running = false;
      });
  };
  setInterval(tick, intervalMs);
  tick();
}

runExclusive('pushOutbox', 60 * 1000, runPushOutboxSweep);
runExclusive('pushReceipts', 15 * 60 * 1000, runPushReceiptSweep);

const PORT = process.env.PORT || 5000;
app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
});
