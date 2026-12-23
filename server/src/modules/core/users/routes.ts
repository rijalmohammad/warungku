import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { ValidatedProductConfig } from '../../../platform/config/types.js';
import { AppError } from '../../../platform/http/errors.js';
import { createUserSchema, patchUserSchema } from './schema.js';
import { createUsersService } from './service.js';

export function createUsersRoutes({
  prisma,
  config: _config,
}: {
  prisma: PrismaClient;
  config: ValidatedProductConfig;
}) {
  const router = Router();
  const usersService = createUsersService(prisma);

  // GET /api/users — OWNER
  router.get('/', async (req, res, next) => {
    try {
      const users = await usersService.listUsers();
      res.json({ data: users });
    } catch (error) {
      next(error);
    }
  });

  // POST /api/users — OWNER
  router.post('/', async (req, res, next) => {
    try {
      const input = createUserSchema.parse(req.body);
      const created = await usersService.createUser(input);
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  });

  // PATCH /api/users/{id} — OWNER
  router.patch('/:id', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw AppError.notFound('NOT_FOUND', 'Staf tidak ditemukan');
      }
      const input = patchUserSchema.parse(req.body);
      const currentStaffId = (res.locals.staff as { id: number }).id;
      const updated = await usersService.updateUser(id, input, currentStaffId);
      res.json(updated);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
