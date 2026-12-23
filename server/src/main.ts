import 'dotenv/config';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { buildApp } from './app.js';
import { ConfigError, loadProductConfig } from './platform/config/loader.js';
import { startIdempotencyCleanup } from './platform/jobs/idempotencyCleanup.js';
import { createLogger } from './platform/observability/logger.js';

const logger = createLogger();

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Variabel lingkungan ${name} wajib diisi`);
  }
  return value;
}

async function main(): Promise<void> {
  // 1. Validasi env sebelum menyentuh apa pun.
  requireEnv('DATABASE_URL');
  requireEnv('SESSION_SECRET');

  const port = Number(process.env.PORT ?? 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT tidak valid: ${process.env.PORT}`);
  }

  // 2. Muat + validasi konfigurasi produk sebelum mendengarkan port (FR-CFG-01).
  const configPathRaw = process.env.PRODUCT_CONFIG_PATH ?? 'config/products/kafe-dinein.json';
  const configPath = path.resolve(configPathRaw.trim() || 'config/products/kafe-dinein.json');
  let config;
  try {
    config = loadProductConfig(configPath, { outletTz: process.env.OUTLET_TZ });
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error('Konfigurasi produk tidak valid:');
      for (const issue of error.issues) console.error(`  - ${issue}`);
      process.exit(1);
    }
    throw error;
  }

  // 3. Hubungkan database sebelum menerima lalu lintas.
  const prisma = new PrismaClient();
  try {
    await prisma.$connect();
  } catch (error) {
    console.error('Tidak dapat terhubung ke database:', error);
    process.exit(1);
  }

  // 4. Rakit aplikasi dan dengarkan port.
  const stopIdempotencyCleanup = startIdempotencyCleanup(prisma, logger);

  const app = buildApp({
    config,
    isReady: async () => {
      try {
        await prisma.$queryRaw`SELECT 1`;
        return true;
      } catch {
        return false;
      }
    },
    prisma,
  });

  const server = app.listen(port, () => {
    logger.info(
      { port, product: config.product, configPath, timezone: config.outletTz },
      'WarungKu siap menerima permintaan',
    );
  });

  const shutdown = (signal: string): void => {
    logger.info({ signal }, 'berhenti menerima permintaan');
    stopIdempotencyCleanup();
    server.close(() => {
      void prisma.$disconnect().finally(() => process.exit(0));
    });
    // Jangan menggantung selamanya bila koneksi yang terbuka tidak menutup.
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((error: unknown) => {
  console.error('Aplikasi gagal dimulai:', error instanceof Error ? error.message : error);
  process.exit(1);
});
