import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { type Express } from 'express';
import type { Logger } from 'pino';
import type { ValidatedProductConfig } from './platform/config/types.js';
import { errorHandler, notFoundHandler } from './platform/http/errors.js';
import { createLogger } from './platform/observability/logger.js';
import { healthRouter } from './platform/observability/health.js';
import { requestId } from './platform/observability/requestId.js';
import { requestLogger } from './platform/observability/requestLogger.js';

export interface AppDependencies {
  config: ValidatedProductConfig;
  /** Diuji dengan stub pada unit test; produksi memakai `SELECT 1`. */
  isReady?: () => Promise<boolean>;
  logger?: Logger;
  /** Direktori hasil `vite build`; bila tidak ada, server hanya melayani API. */
  staticDir?: string;
}

const NO_DATABASE_YET = async (): Promise<boolean> => true;

/**
 * Merakit middleware platform + route yang tersedia pada fase ini.
 * Modul inti dan fitur akan didaftarkan ke sini pada F2 dan seterusnya.
 */
export function buildApp({
  config,
  isReady = NO_DATABASE_YET,
  logger = createLogger(
    process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
  ),
  staticDir = process.env.STATIC_DIR ?? path.resolve(process.cwd(), 'web/dist'),
}: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(requestId);
  app.use(requestLogger(logger));
  app.use(express.json({ limit: '1mb' }));

  app.use(healthRouter({ config, isReady }));

  // Route API yang tidak dikenal tetap memakai amplop error standar.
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
