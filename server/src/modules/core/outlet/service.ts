import type { PrismaClient } from '@prisma/client';
import type { PatchOutletInput } from './schema.js';
import { AppError } from '../../../platform/http/errors.js';

export function createOutletService(prisma: PrismaClient) {
  return {
    async getOutlet() {
      return prisma.outlet.findUnique({ where: { id: 1 } });
    },

    async patchOutlet(input: PatchOutletInput) {
      const outlet = await prisma.outlet.findUnique({ where: { id: 1 } });
      if (!outlet) {
        throw AppError.notFound('NOT_FOUND', 'Outlet tidak ditemukan');
      }
      return prisma.outlet.update({
        where: { id: 1 },
        data: input,
      });
    },
  };
}
