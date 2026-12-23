import type { PrismaClient } from '@prisma/client';
import type { CreateMenuItemInput, MenuItemQuery, PatchMenuItemInput } from './schema.js';
import { AppError } from '../../../platform/http/errors.js';

export function createMenuService(prisma: PrismaClient) {
  return {
    async listMenuItems(query: MenuItemQuery, staffRoles: string[]) {
      const isOwner = staffRoles.includes('OWNER');

      const where: Record<string, unknown> = {};
      if (query.categoryId !== undefined) {
        where.categoryId = query.categoryId;
      }
      if (!query.includeSoldOut) {
        where.soldOut = false;
      }
      if (!isOwner || !query.includeDeleted) {
        where.deletedAt = null;
      }
      // CASHIER tidak boleh melihat item terhapus
      if (!isOwner) {
        where.deletedAt = null;
      }

      if (query.q) {
        where.name = { contains: query.q, mode: 'insensitive' };
      }

      const items = await prisma.menuItem.findMany({
        where,
        include: { category: { select: { id: true, name: true } } },
        orderBy: [{ category: { sortOrder: 'asc' } }, { name: 'asc' }],
        take: 50,
      });

      return items.map((item) => ({
        id: item.id,
        name: item.name,
        price: item.price,
        description: item.description,
        photoUrl: item.photoUrl,
        soldOut: item.soldOut,
        categoryId: item.categoryId,
        categoryName: item.category?.name ?? null,
        optionGroups: [],
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      }));
    },

    async createMenuItem(input: CreateMenuItemInput) {
      if (input.categoryId != null) {
        const category = await prisma.category.findUnique({
          where: { id: input.categoryId },
        });
        if (!category) {
          throw AppError.notFound('NOT_FOUND', 'Kategori tidak ditemukan');
        }
      }

      return prisma.menuItem.create({
        data: {
          name: input.name,
          price: input.price,
          description: input.description ?? null,
          photoUrl: input.photoUrl ?? null,
          soldOut: input.soldOut ?? false,
          categoryId: input.categoryId ?? null,
        },
        include: { category: { select: { id: true, name: true } } },
      });
    },

    async getMenuItem(id: number) {
      const item = await prisma.menuItem.findUnique({
        where: { id },
        include: { category: { select: { id: true, name: true } } },
      });
      if (!item || item.deletedAt !== null) {
        throw AppError.notFound('NOT_FOUND', 'Item menu tidak ditemukan');
      }
      return item;
    },

    async updateMenuItem(id: number, input: PatchMenuItemInput, staffRoles: string[]) {
      const item = await prisma.menuItem.findUnique({ where: { id } });
      if (!item || item.deletedAt !== null) {
        throw AppError.notFound('NOT_FOUND', 'Item menu tidak ditemukan');
      }

      const isOwner = staffRoles.includes('OWNER');
      const isCashier = staffRoles.includes('CASHIER');

      // CASHIER hanya boleh mengubah soldOut
      if (!isOwner && isCashier) {
        const forbiddenFields = Object.keys(input).filter(
          (k) => k !== 'soldOut' && k !== undefined,
        );
        if (forbiddenFields.length > 0) {
          throw AppError.forbidden('FORBIDDEN', 'Kasir hanya boleh mengubah status soldOut');
        }
      }

      if (input.categoryId !== undefined && input.categoryId !== null) {
        const category = await prisma.category.findUnique({
          where: { id: input.categoryId },
        });
        if (!category) {
          throw AppError.notFound('NOT_FOUND', 'Kategori tidak ditemukan');
        }
      }

      const data: Record<string, unknown> = {};
      if (input.name !== undefined) data.name = input.name;
      if (input.price !== undefined) data.price = input.price;
      if (input.description !== undefined) data.description = input.description;
      if (input.photoUrl !== undefined) data.photoUrl = input.photoUrl;
      if (input.soldOut !== undefined) data.soldOut = input.soldOut;
      if (input.categoryId !== undefined) {
        data.categoryId = input.categoryId;
      }

      return prisma.menuItem.update({
        where: { id },
        data,
        include: { category: { select: { id: true, name: true } } },
      });
    },

    async deleteMenuItem(id: number) {
      const item = await prisma.menuItem.findUnique({ where: { id } });
      if (!item) {
        throw AppError.notFound('NOT_FOUND', 'Item menu tidak ditemukan');
      }

      // Cek apakah masih dirujuk pesanan terbuka (NEW, PREPARING, READY)
      const openOrders = await prisma.order.count({
        where: {
          items: { some: { menuItemId: id } },
          status: { in: ['NEW', 'PREPARING', 'READY'] },
        },
      });
      if (openOrders > 0) {
        throw AppError.conflict('MENU_ITEM_IN_USE', 'Item menu masih dirujuk pesanan yang terbuka');
      }

      return prisma.menuItem.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
    },
  };
}
