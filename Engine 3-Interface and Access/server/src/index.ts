import 'dotenv/config';
import express from 'express';
import cors from 'cors';

const app: express.Express = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ────────────────────────────────────────────────
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Health Check ──────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'GYMVERSE 3D API',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
});

// ── Routes (will be added per phase) ─────────────────────────
import authRoutes from './modules/auth/auth.routes';
import memberRoutes from './modules/members/member.routes';
import membershipRoutes from './modules/memberships/membership.routes';
import slotRoutes from './modules/slots/slot.routes';
import bookingRoutes from './modules/bookings/booking.routes';
import gymRoutes from './modules/gym/gym.routes';
import adminRoutes from './modules/admin/admin.routes';
import achievementRoutes from './modules/achievements/achievement.routes';
import {
  cleanupAndRegenerateFutureSlots,
  DEFAULT_SLOT_HORIZON_DAYS,
  ensureSlotsForNextDays,
} from './utils/slotGenerator.service';
import { loadAdminAccountsFromDotenv, syncAdminAccountsFromEnv } from './utils/adminAccounts';

loadAdminAccountsFromDotenv();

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
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

async function startServer() {
  if (process.env.NODE_ENV !== 'test') {
    await syncAdminAccountsFromEnv()
      .then((synced) => {
        if (synced > 0) {
          console.log(`👤 Synced ${synced} admin account(s) from ADMIN_ACCOUNTS.`);
        }
      })
      .catch((err) => {
        console.warn('[Auth] Admin account sync skipped on startup:', err?.message || err);
      });
  }

  app.listen(PORT, () => {
    console.log(`\n🏋️  GYMVERSE 3D API running on http://localhost:${PORT}`);
    console.log(`📋  Health check: http://localhost:${PORT}/health\n`);

    if (process.env.NODE_ENV !== 'test') {
      cleanupAndRegenerateFutureSlots(DEFAULT_SLOT_HORIZON_DAYS)
        .then(({ deleted, created }) => {
          if (deleted > 0) {
            console.log(`🧹 Cleaned up ${deleted} off-schedule unbooked future slot(s).`);
          }
          if (created > 0) {
            console.log(`📅 Generated ${created} rolling gym slots for the next ${DEFAULT_SLOT_HORIZON_DAYS} days.`);
          }
        })
        .catch((err) => {
          console.warn('[Slots] Rolling slot generation skipped on startup:', err?.message || err);
        });

      const refreshTimer = setInterval(() => {
        ensureSlotsForNextDays(DEFAULT_SLOT_HORIZON_DAYS).catch((err) => {
          console.warn('[Slots] Rolling slot generation failed:', err?.message || err);
        });
      }, SIX_HOURS_MS);
      refreshTimer.unref();
    }
  });
}

void startServer();

export default app;
