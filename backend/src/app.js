import express from 'express';
import cors from 'cors';
import passport from 'passport';
import { corsOptions } from './config/cors.js';
import { configurePassport } from './config/passport.js';
import { testConnection } from './db/pool.js';
import { errorHandler } from './middleware/errorHandler.js';
import authRoutes from './modules/auth/auth.routes.js';
import billsRoutes from './modules/bills/bills.routes.js';
import catalogRoutes from './modules/catalog/catalog.routes.js';
import checkoutRoutes from './modules/checkout/checkout.routes.js';
import ledgerRoutes from './modules/ledger/ledger.routes.js';
import mediaRoutes from './modules/media/media.routes.js';
import ordersRoutes from './modules/orders/orders.routes.js';
import paymentsRoutes from './modules/payments/payments.routes.js';
import profileRoutes from './modules/profile/profile.routes.js';
import scheduleRoutes from './modules/schedule/schedule.routes.js';

/** Build the Express app without starting a server. */
export function createApp() {
  const app = express();
  app.use(cors(corsOptions()));
  // The raw bytes are kept because webhook signatures are computed over them.
  app.use(express.json({ verify: (req, _res, buf) => { req.rawBody = buf; } }));
  configurePassport();
  app.use(passport.initialize());

  app.get('/api/health', async (_req, res) => {
    try {
      const now = await testConnection();
      res.json({ ok: true, service: 'Shree Nidhi Store API', database: process.env.DB_NAME, dbTime: now });
    } catch (err) {
      res.status(500).json({ ok: false, message: err.message });
    }
  });

  app.use('/api/auth', authRoutes);
  app.use(
    '/api',
    catalogRoutes,
    ledgerRoutes,
    ordersRoutes,
    billsRoutes,
    profileRoutes,
    scheduleRoutes,
    mediaRoutes,
    checkoutRoutes,
    paymentsRoutes
  );

  app.use(errorHandler);
  return app;
}
