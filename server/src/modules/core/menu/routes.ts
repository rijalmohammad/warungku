import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { ValidatedProductConfig } from '../../../platform/config/types.js';
import { rbac } from '../../../platform/http/rbac.js';
import { createMenuItemSchema, menuItemQuerySchema, patchMenuItemSchema } from './schema.js';
import { createMenuService } from './service.js';
import { AppError } from '../../../platform/http/errors.js';

export function createMenuRoutes({
  prisma,
  config: _config,
}: {
  prisma: PrismaClient;
  config: ValidatedProductConfig;
}) {
  const router = Router();
  const menuService = createMenuService(prisma);

  // GET /api/menu-items — semua staf
  router.get('/', rbac([]), async (req, res, next) => {
    try {
      const query = menuItemQuerySchema.parse(req.query);
      const staff = res.locals.staff as { roles: string[] } | undefined;
      const roles = staff?.roles ?? [];
      const items = await menuService.listMenuItems(query, roles);
      res.json({ data: items });
    } catch (error) {
      next(error);
    }
  });

  // POST /api/menu-items — OWNER
  router.post('/', rbac(['OWNER']), async (req, res, next) => {
    try {
      const input = createMenuItemSchema.parse(req.body);
      const created = await menuService.createMenuItem(input);
      res.status(201).json({
        id: created.id,
        name: created.name,
        price: created.price,
        description: created.description,
        photoUrl: created.photoUrl,
        soldOut: created.soldOut,
        categoryId: created.categoryId,
        categoryName: created.category?.name ?? null,
        optionGroups: [],
        createdAt: created.createdAt,
        updatedAt: created.updatedAt,
      });
    } catch (error) {
      next(error);
    }
  });

  // PATCH /api/menu-items/{id} — OWNER; CASHIER hanya soldOut
  router.patch('/:id', rbac(['OWNER', 'CASHIER']), async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw AppError.notFound('NOT_FOUND', 'Item menu tidak ditemukan');
      }
      const input = patchMenuItemSchema.parse(req.body);
      const staff = res.locals.staff as { roles: string[] } | undefined;
      const roles = staff?.roles ?? [];
      const updated = await menuService.updateMenuItem(id, input, roles);
      res.json({
        id: updated.id,
        name: updated.name,
        price: updated.price,
        description: updated.description,
        photoUrl: updated.photoUrl,
        soldOut: updated.soldOut,
        categoryId: updated.categoryId,
        categoryName: updated.category?.name ?? null,
        optionGroups: [],
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
      });
    } catch (error) {
      next(error);
    }
  });

  // DELETE /api/menu-items/{id} — OWNER
  router.delete('/:id', rbac(['OWNER']), async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw AppError.notFound('NOT_FOUND', 'Item menu tidak ditemukan');
      }
      await menuService.deleteMenuItem(id);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  return router;
}
