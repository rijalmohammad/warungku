import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { ValidatedProductConfig } from '../../../platform/config/types.js';
import { patchOutletSchema } from './schema.js';
import { createOutletService } from './service.js';

export function createOutletRoutes({
  prisma,
  config: _config,
}: {
  prisma: PrismaClient;
  config: ValidatedProductConfig;
}) {
  const router = Router();
  const outletService = createOutletService(prisma);

  // PATCH /api/outlet — OWNER
  router.patch('/', async (req, res, next) => {
    try {
      const input = patchOutletSchema.parse(req.body);
      const updated = await outletService.patchOutlet(input);
      res.json({
        id: updated.id,
        name: updated.name,
        address: updated.address ?? null,
        qrisImage: updated.qrisImage ?? null,
        bankAccount: updated.bankAccount ?? null,
        timezone: updated.timezone,
        updatedAt: updated.updatedAt,
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
