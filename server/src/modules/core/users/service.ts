import type { PrismaClient } from '@prisma/client';
import type { CreateUserInput, PatchUserInput } from './schema.js';
import { hashPassword } from '../../../platform/auth/password.js';
import { revokeAllSessionsForStaff } from '../../../platform/auth/session.js';
import { AppError } from '../../../platform/http/errors.js';

export function createUsersService(prisma: PrismaClient) {
  return {
    async listUsers() {
      return prisma.staff.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          roles: true,
          active: true,
          createdAt: true,
        },
        orderBy: { name: 'asc' },
        take: 20,
      });
    },

    async createUser(input: CreateUserInput) {
      const existing = await prisma.staff.findUnique({ where: { email: input.email } });
      if (existing) {
        throw AppError.conflict('EMAIL_TAKEN', 'Email sudah dipakai staf lain');
      }

      const passwordHash = await hashPassword(input.password);
      return prisma.staff.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash,
          roles: input.roles,
          active: true,
        },
        select: {
          id: true,
          name: true,
          email: true,
          roles: true,
          active: true,
          createdAt: true,
        },
      });
    },

    async getUser(id: number) {
      const staff = await prisma.staff.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          email: true,
          roles: true,
          active: true,
          createdAt: true,
        },
      });
      if (!staff) {
        throw AppError.notFound('NOT_FOUND', 'Staf tidak ditemukan');
      }
      return staff;
    },

    async updateUser(id: number, input: PatchUserInput, _currentStaffId: number) {
      const staff = await prisma.staff.findUnique({ where: { id } });
      if (!staff) {
        throw AppError.notFound('NOT_FOUND', 'Staf tidak ditemukan');
      }

      // Cek email duplikat jika diubah
      if (input.email && input.email !== staff.email) {
        const existing = await prisma.staff.findUnique({ where: { email: input.email } });
        if (existing) {
          throw AppError.conflict('EMAIL_TAKEN', 'Email sudah dipakai staf lain');
        }
      }

      // Cek LAST_OWNER_REQUIRED: nonaktifkan atau cabut peran OWNER terakhir
      const isOwner = staff.roles.includes('OWNER');
      const newRoles = input.roles ?? staff.roles;
      const newActive = input.active ?? staff.active;
      const willBeOwner = newRoles.includes('OWNER');

      if (isOwner && (!willBeOwner || !newActive)) {
        const activeOwners = await prisma.staff.count({
          where: { active: true, roles: { has: 'OWNER' } },
        });
        if (activeOwners <= 1) {
          throw AppError.conflict('LAST_OWNER_REQUIRED', 'Minimal harus ada satu pemilik aktif');
        }
      }

      const data: Record<string, unknown> = {};
      if (input.name !== undefined) data.name = input.name;
      if (input.email !== undefined) data.email = input.email;
      if (input.password !== undefined) {
        data.passwordHash = await hashPassword(input.password);
        // Reset kata sandi memutus semua sesi staf ini
        await revokeAllSessionsForStaff(prisma, id);
      }
      if (input.roles !== undefined) data.roles = input.roles;
      if (input.active !== undefined) data.active = input.active;

      return prisma.staff.update({
        where: { id },
        data,
        select: {
          id: true,
          name: true,
          email: true,
          roles: true,
          active: true,
          createdAt: true,
        },
      });
    },
  };
}
