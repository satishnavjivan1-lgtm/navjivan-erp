import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { healthRouter } from './routes/health';
import { authRouter } from './routes/auth';
import { flatsRouter } from './routes/flats';
import { societyRouter } from './routes/society';
import { adminRouter } from './routes/admin';
import { gateRouter } from './routes/gate';
import { dailyHelpRouter } from './routes/daily-help';
import { paymentsRouter } from './routes/payments';
import { communityRouter } from './routes/community';
import { accountingRouter } from './routes/accounting';
import { marketplaceRouter } from './routes/marketplace';
import { uploadsRouter, UPLOADS_DIR } from './routes/uploads';

export function createApp() {
  const app = express();

  const configuredOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
    : ['*'];

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (
          configuredOrigins.includes('*') ||
          configuredOrigins.includes(origin) ||
          /^https:\/\/web(-[a-z0-9-]+)?\.vercel\.app$/i.test(origin) ||
          /^https:\/\/[a-z0-9-]+-navjivan2\.vercel\.app$/i.test(origin) ||
          /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
        ) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '8mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR));

  app.get('/', (_req, res) => {
    res.json({
      name: 'Navjivan ERP API',
      version: '1.0.0',
      health: '/health',
    });
  });

  app.use('/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/flats', flatsRouter);
  app.use('/api/societies', societyRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/gate', gateRouter);
  app.use('/api/daily-help', dailyHelpRouter);
  app.use('/api/payments', paymentsRouter);
  app.use('/api/community', communityRouter);
  app.use('/api/accounting', accountingRouter);
  app.use('/api/marketplace', marketplaceRouter);
  app.use('/api/uploads', uploadsRouter);

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      console.error('[API Error]', err);
      res.status(500).json({
        error: 'Internal server error',
        message: err instanceof Error ? err.message : 'Unexpected error',
      });
    },
  );

  return app;
}
