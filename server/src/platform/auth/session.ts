import { randomBytes } from 'node:crypto';
import { createHash } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../http/errors.js';

const TOKEN_BYTES = 32;
const TTL_MS = 12 * 60 * 60 * 1000; // 12 jam absolut

export function createSessionToken(): string {
  return randomBytes(TOKEN_BYTES).toString('hex');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export interface SessionContext {
  staff: {
    id: number;
    name: string;
    email: string;
    roles: string[];
    active: boolean;
    createdAt: Date;
  };
  sessionId: string;
  expiresAt: Date;
}

/** Buat baris Session baru dan kembalikan token mentah (dikirim lewat cookie). */
export async function createSession(
  prisma: PrismaClient,
  staffId: number,
): Promise<{ token: string; sessionId: string; expiresAt: Date }> {
  const token = createSessionToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + TTL_MS);
  const session = await prisma.session.create({
    data: { id: tokenHash, staffId, expiresAt },
  });
  return { token, sessionId: session.id, expiresAt };
}

/** Cabut satu sesi menurut hash token. */
export async function revokeSession(prisma: PrismaClient, tokenHash: string): Promise<void> {
  await prisma.session.deleteMany({ where: { id: tokenHash } });
}

/** Cabut semua sesi milik staf (dipakai saat dinonaktifkan atau kata sandi di-reset). */
export async function revokeAllSessionsForStaff(
  prisma: PrismaClient,
  staffId: number,
): Promise<void> {
  await prisma.session.deleteMany({ where: { staffId } });
}

/** Validasi cookie sid. Mengembalikan konteks sesi bila valid, null bila tidak. */
export async function authenticateSession(
  prisma: PrismaClient,
  token: string,
): Promise<SessionContext | null> {
  const tokenHash = hashToken(token);
  const now = new Date();
  const session = await prisma.session.findUnique({
    where: { id: tokenHash },
    include: { staff: true },
  });
  if (!session) return null;
  if (session.expiresAt < now) return null;
  if (!session.staff.active) return null;
  return {
    staff: {
      id: session.staff.id,
      name: session.staff.name,
      email: session.staff.email,
      roles: session.staff.roles as string[],
      active: session.staff.active,
      createdAt: session.staff.createdAt,
    },
    sessionId: session.id,
    expiresAt: session.expiresAt,
  };
}

/**
 * Middleware sesi untuk route yang memerlukan autentikasi.
 * - Tidak ada cookie `sid` → `401 UNAUTHENTICATED`.
 * - Sesi tidak ditemukan / lewat 12 jam / staf nonaktif → `401 SESSION_EXPIRED`.
 *   Cookie `sid` dan `csrf` dibuang agar klien membersihkan keadaan lokal.
 */
export function sessionMiddleware(prisma: PrismaClient) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const cookies = parseCookies(req.header('cookie'));
    const token = cookies.sid;
    if (!token) {
      return next(AppError.unauthorized('UNAUTHENTICATED', 'Silakan masuk terlebih dahulu'));
    }
    const ctx = await authenticateSession(prisma, token);
    if (!ctx) {
      res.clearCookie('sid', { path: '/' });
      res.clearCookie('csrf', { path: '/' });
      return next(
        AppError.unauthorized('SESSION_EXPIRED', 'Sesi sudah berakhir, silakan masuk lagi'),
      );
    }
    res.locals.staff = ctx.staff;
    res.locals.sessionId = ctx.sessionId;
    next();
  };
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key) cookies[key] = value;
  }
  return cookies;
}
