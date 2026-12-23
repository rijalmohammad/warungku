import express, { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { ValidatedProductConfig } from '../../../platform/config/types.js';
import { loginSchema } from './schema.js';
import { createAuthService } from './service.js';

export function createAuthRoutes({
  prisma,
  config: _config,
  clientIp,
}: {
  prisma: PrismaClient;
  config: ValidatedProductConfig;
  clientIp: (req: express.Request) => string;
}) {
  const router = Router();
  const auth = createAuthService({ prisma, clientIp });

  router.use(express.json({ limit: '1mb' }));

  // POST /api/auth/login — publik, tidak memerlukan sesi
  router.post('/login', async (req, res, next) => {
    try {
      const input = loginSchema.parse(req.body);
      const { staff, session, token, csrfToken } = await auth.login(input, req);

      res.cookie('sid', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 12 * 60 * 60 * 1000,
      });
      res.cookie('csrf', csrfToken, {
        httpOnly: false,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 12 * 60 * 60 * 1000,
      });

      res.json({ staff, session });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
