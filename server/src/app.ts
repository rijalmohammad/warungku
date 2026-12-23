import cookieParser from 'cookie-parser';
import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { type Express, Router } from 'express';
import type { Logger } from 'pino';
import type { PrismaClient } from '@prisma/client';
import type { ValidatedProductConfig } from './platform/config/types.js';
import { errorHandler, notFoundHandler } from './platform/http/errors.js';
import { createLogger } from './platform/observability/logger.js';
import { healthRouter } from './platform/observability/health.js';
import { requestId } from './platform/observability/requestId.js';
import { requestLogger } from './platform/observability/requestLogger.js';
import { sessionMiddleware, hashToken } from './platform/auth/session.js';
import { csrfMiddleware } from './platform/auth/csrf.js';
import { rbac } from './platform/http/rbac.js';
import { createAuthRoutes } from './modules/core/auth/routes.js';
import { createAuthService } from './modules/core/auth/service.js';
import { createConfigRoutes } from './modules/core/config/routes.js';
import { createOutletRoutes } from './modules/core/outlet/routes.js';
import { createUsersRoutes } from './modules/core/users/routes.js';
import { createMenuRoutes } from './modules/core/menu/routes.js';

export interface AppDependencies {
  config: ValidatedProductConfig;
  isReady?: () => Promise<boolean>;
  logger?: Logger;
  staticDir?: string;
  prisma: PrismaClient;
}

const NO_DATABASE_YET = async (): Promise<boolean> => true;

const clientIp = (req: express.Request): string => {
  const forwarded = req.headers?.['x-forwarded-for'];
  const ipList = Array.isArray(forwarded) ? forwarded : String(forwarded ?? '').split(',');
  const first = ipList[0]?.trim();
  if (first) return first;
  return req.ip ?? '0.0.0.0';
};

/**
 * Merakit middleware platform + semua route F2.
 * - `POST /api/auth/login` publik (tanpa sesi).
 * - Sisa `/api` memerlukan sesi valid + CSRF pada permintaan tulis.
 * - Setiap route menerapkan RBAC sesuai peran yang dibutuhkan.
 */
export function buildApp({
  config,
  isReady = NO_DATABASE_YET,
  logger = createLogger(
    process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
  ),
  staticDir = process.env.STATIC_DIR ?? path.resolve(process.cwd(), 'web/dist'),
  prisma,
}: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(requestId);
  app.use(requestLogger(logger));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use(healthRouter({ config, isReady }));

  // --- Publik: login tidak memerlukan sesi ---
  app.use('/api/auth', createAuthRoutes({ prisma, config, clientIp }));

  // --- Terautentikasi: sesi + CSRF untuk seluruh /api selain login ---
  app.use('/api', sessionMiddleware(prisma));
  app.use('/api', csrfMiddleware());

  // Route auth yang butuh sesi: logout dan me
  app.use('/api/auth', createSessionAuthRoutes({ prisma, clientIp }));

  // Route inti
  app.use('/api/config', rbac([]), createConfigRoutes({ prisma, config }));
  app.use('/api/menu-items', createMenuRoutes({ prisma, config }));
  app.use('/api/users', rbac(['OWNER']), createUsersRoutes({ prisma, config }));
  app.use('/api/outlet', rbac(['OWNER']), createOutletRoutes({ prisma, config }));

  // Route API tak dikenal → amplop error standar
  app.use('/api', notFoundHandler);

  if (existsSync(path.join(staticDir, 'index.html'))) {
    app.use(express.static(staticDir, { index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  } else {
    app.use(notFoundHandler);
  }

  app.use(errorHandler);
  return app;
}

/**
 * Route auth yang memerlukan sesi: logout dan me.
 * CSRF sudah diterapkan secara global untuk /api (kecuali login).
 */
function createSessionAuthRoutes({
  prisma,
  clientIp,
}: {
  prisma: PrismaClient;
  clientIp: (req: express.Request) => string;
}) {
  const router = Router();
  router.use(express.json({ limit: '1mb' }));

  const authService = createAuthService({ prisma, clientIp });

  router.use(rbac([])); // semua staf terautentikasi

  router.post('/logout', async (req, res, next) => {
    try {
      const cookies = req.cookies ?? {};
      const tokenHash = hashToken(cookies.sid ?? '');
      await authService.logout(tokenHash);
      res.clearCookie('sid', { path: '/' });
      res.clearCookie('csrf', { path: '/' });
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  router.get('/me', async (req, res, next) => {
    try {
      const cookies = req.cookies ?? {};
      const tokenHash = hashToken(cookies.sid ?? '');
      const result = await authService.me(tokenHash);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
