import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { ValidatedProductConfig } from '../../../platform/config/types.js';
import { createConfigService } from './service.js';

export function createConfigRoutes({
  prisma,
  config,
}: {
  prisma: PrismaClient;
  config: ValidatedProductConfig;
}) {
  const router = Router();
  const configService = createConfigService({ prisma, config });

  router.get('/', async (req, res, next) => {
    try {
      const staff = res.locals.staff as { roles: string[] } | undefined;
      const roles = staff?.roles ?? [];
      const result = await configService.getConfig(roles);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
