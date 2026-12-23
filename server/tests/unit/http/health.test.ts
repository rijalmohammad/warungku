import path from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app.js';
import { loadProductConfig } from '../../../src/platform/config/loader.js';
import type { PrismaClient } from '@prisma/client';

const repoRoot = path.resolve(import.meta.dirname, '../../../..');
const config = loadProductConfig(path.join(repoRoot, 'config/products/kafe-dinein.json'));
const noStaticDir = path.join(repoRoot, 'tidak-ada-dist');

// Mock Prisma cukup untuk uji kesehatan (session.findUnique mengembalikan null
// → setiap permintaan /api tanpa cookie sid mendapat 401 UNAUTHENTICATED).
const mockPrisma = {
  session: {
    findUnique: async () => null,
  },
} as unknown as PrismaClient;

describe('endpoint kesehatan', () => {
  it('GET /healthz menjawab 200 dan mencerminkan X-Request-Id', async () => {
    const app = buildApp({ config, staticDir: noStaticDir, prisma: mockPrisma });
    const response = await request(app).get('/healthz').set('X-Request-Id', 'uji-request-123');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
    expect(response.headers['x-request-id']).toBe('uji-request-123');
  });

  it('GET /healthz membuat request id baru bila header tidak aman', async () => {
    const app = buildApp({ config, staticDir: noStaticDir, prisma: mockPrisma });
    const response = await request(app).get('/healthz').set('X-Request-Id', 'x');

    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('GET /readyz menjawab 200 saat database siap', async () => {
    const app = buildApp({
      config,
      isReady: async () => true,
      staticDir: noStaticDir,
      prisma: mockPrisma,
    });
    const response = await request(app).get('/readyz');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'ready', product: 'Kafe Dine-in' });
  });

  it('GET /readyz menjawab 503 saat database tidak siap', async () => {
    const app = buildApp({
      config,
      isReady: async () => false,
      staticDir: noStaticDir,
      prisma: mockPrisma,
    });
    const response = await request(app).get('/readyz');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'not_ready' });
  });

  it('GET /readyz menjawab 503 saat pemeriksaan melempar error', async () => {
    const app = buildApp({
      config,
      isReady: async () => {
        throw new Error('koneksi putus');
      },
      staticDir: noStaticDir,
      prisma: mockPrisma,
    });
    const response = await request(app).get('/readyz');

    expect(response.status).toBe(503);
  });

  it('route API tak dikenal tanpa sesi → 401 UNAUTHENTICATED', async () => {
    const app = buildApp({ config, staticDir: noStaticDir, prisma: mockPrisma });
    const response = await request(app).get('/api/tidak-ada');

    expect(response.status).toBe(401);
    expect(response.body.error).toBe('UNAUTHENTICATED');
  });
});
