import { Router } from 'express';
import type { ValidatedProductConfig } from '../config/types.js';

export interface HealthDeps {
  config: ValidatedProductConfig;
  /** Pemeriksaan siap-pakai; biasanya `SELECT 1` ke database. */
  isReady: () => Promise<boolean>;
}

/**
 * `/healthz` = proses hidup; `/readyz` = database + konfigurasi siap
 * (ARCHITECTURE.md §12.4). Keduanya di luar `/api` dan tanpa autentikasi.
 */
export function healthRouter({ config, isReady }: HealthDeps): Router {
  const router = Router();

  router.get('/healthz', (_req, res) => {
    res.json({ status: 'ok' });
  });

  router.get('/readyz', async (_req, res) => {
    try {
      const ready = await isReady();
      if (ready) {
        res.json({ status: 'ready', product: config.product, version: config.version });
        return;
      }
      res.status(503).json({ status: 'not_ready' });
    } catch {
      res.status(503).json({ status: 'not_ready' });
    }
  });

  return router;
}
