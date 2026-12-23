import type { PrismaClient } from '@prisma/client';
import type { Logger } from 'pino';

/** Idempotency-Key disimpan 24 jam (ADR-5, API.md §2.6). */
export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export async function deleteExpiredIdempotencyKeys(prisma: PrismaClient): Promise<number> {
  const result = await prisma.idempotencyKey.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  });
  return result.count;
}

/**
 * Kerangka job pembersih (F1). Berjalan setiap jam dan tidak menahan proses
 * tetap hidup saat shutdown. F3 memakai tabel ini untuk pembuatan pesanan.
 */
export function startIdempotencyCleanup(
  prisma: PrismaClient,
  logger: Logger,
  intervalMs = 60 * 60 * 1000,
): () => void {
  const run = (): void => {
    void deleteExpiredIdempotencyKeys(prisma)
      .then((count) => {
        if (count > 0) logger.debug({ count }, 'kunci idempotensi kedaluwarsa dihapus');
      })
      .catch((error: unknown) => {
        logger.warn({ err: error }, 'job pembersih idempotensi gagal');
      });
  };

  run();
  const timer = setInterval(run, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
