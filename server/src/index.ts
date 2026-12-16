import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

const app: express.Express = express();
const PORT = process.env.PORT || 3000;

function getAllowedCorsOrigins(): string[] {
  const configured = [
    process.env.CLIENT_URL || 'http://localhost:5173',
    ...(process.env.TRUSTED_ORIGINS || '').split(','),
  ]
    .map((v) => v.trim())
    .filter(Boolean);
  return Array.from(new Set(configured));
}

// ── Middleware ────────────────────────────────────────────────
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const allowed = getAllowedCorsOrigins();
      if (allowed.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Origin not allowed by CORS'));
      }
    },
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Health Check ──────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'GYMVERSE 3D API (SQLite)',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
});

// ── Routes ────────────────────────────────────────────────────
import { csrfProtection } from './middleware/auth.middleware';
import authRoutes from './modules/auth/auth.routes';
import memberRoutes from './modules/members/member.routes';
import membershipRoutes from './modules/memberships/membership.routes';
import slotRoutes from './modules/slots/slot.routes';
import bookingRoutes from './modules/bookings/booking.routes';
import gymRoutes from './modules/gym/gym.routes';
import adminRoutes from './modules/admin/admin.routes';
import achievementRoutes from './modules/achievements/achievement.routes';
import { ensureSqliteConfigured } from './config/database';
import { DEFAULT_ROLLING_WINDOW_DAYS, ensureRollingSlots } from './utils/slotGenerator.service';

app.use(csrfProtection);
app.use('/api/auth', authRoutes);
app.use('/api/members', memberRoutes);
app.use('/api/memberships', membershipRoutes);
app.use('/api/slots', slotRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/gym', gymRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/achievements', achievementRoutes);

// ── 404 Handler ───────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ success: false, error: 'Route not found' });
});

// ── Global Error Handler ──────────────────────────────────────
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[Error]', err.message);
  res.status(500).json({ success: false, error: 'Internal server error' });
});

// ── Start Server ──────────────────────────────────────────────
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

if (process.env.NODE_ENV !== 'test') {
  ensureSqliteConfigured()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`\n🏋️  GYMVERSE 3D API running on http://localhost:${PORT}`);
        console.log(`📋  Health check: http://localhost:${PORT}/health\n`);

        ensureRollingSlots(DEFAULT_ROLLING_WINDOW_DAYS)
          .then((created) => {
            if (created > 0) {
              console.log(`📅 Generated ${created} rolling gym slots for the next ${DEFAULT_ROLLING_WINDOW_DAYS} days.`);
            }
          })
          .catch((err) => {
            console.warn('[Slots] Rolling slot generation skipped on startup:', err?.message || err);
          });

        const dailyTimer = setInterval(() => {
          ensureRollingSlots(DEFAULT_ROLLING_WINDOW_DAYS).catch((err) => {
            console.warn('[Slots] Daily rolling slot generation failed:', err?.message || err);
          });
        }, ONE_DAY_MS);
        dailyTimer.unref();
      });
    })
    .catch((err) => {
      console.error('[Startup] Failed to configure database:', err);
      process.exit(1);
    });
}

export default app;
