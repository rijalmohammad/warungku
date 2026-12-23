import type { PrismaClient } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { deleteExpiredIdempotencyKeys } from '../../../src/platform/jobs/idempotencyCleanup.js';

describe('pembersih kunci idempotensi', () => {
  it('menghapus kunci yang expiresAt-nya sudah lewat', async () => {
    const deleteMany = vi.fn().mockResolvedValue({ count: 3 });
    const prisma = { idempotencyKey: { deleteMany } } as unknown as PrismaClient;

    const deleted = await deleteExpiredIdempotencyKeys(prisma);

    expect(deleted).toBe(3);
    expect(deleteMany).toHaveBeenCalledTimes(1);
    const where = deleteMany.mock.calls[0]?.[0].where as {
      expiresAt: { lt: Date };
    };
    expect(where.expiresAt.lt).toBeInstanceOf(Date);
  });
});
