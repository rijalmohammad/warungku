import type { PrismaClient } from '@prisma/client';
import type { LoginInput } from './schema.js';
import type express from 'express';
import { hashPassword, verifyPassword } from '../../../platform/auth/password.js';
import {
  createSession,
  revokeAllSessionsForStaff,
  revokeSession,
} from '../../../platform/auth/session.js';
import { createCsrfToken } from '../../../platform/auth/csrf.js';
import { AppError } from '../../../platform/http/errors.js';

const MAX_LOGIN_ATTEMPTS = 10;
const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 menit

// Penghitung kegagalan login di memori per (IP, email). Tutorial skala kecil;
// produksi boleh ganti dengan Redis.
const attempts = new Map<string, { count: number; firstAttempt: number }>();

function rateKey(ip: string, email: string): string {
  return `${ip}|${email.toLowerCase()}`;
}

function recordFailure(ip: string, email: string): void {
  const key = rateKey(ip, email);
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || now - entry.firstAttempt > RATE_WINDOW_MS) {
    attempts.set(key, { count: 1, firstAttempt: now });
    return;
  }
  entry.count += 1;
}

function getFailures(ip: string, email: string): number {
  const entry = attempts.get(rateKey(ip, email));
  if (!entry) return 0;
  if (Date.now() - entry.firstAttempt > RATE_WINDOW_MS) {
    attempts.delete(rateKey(ip, email));
    return 0;
  }
  return entry.count;
}

function rateLimitedError() {
  const err = new Error('Terlalu banyak percobaan masuk, coba lagi nanti') as Error & {
    status: number;
    code: string;
  };
  err.status = 429;
  err.code = 'RATE_LIMITED';
  err.name = 'AppError';
  return err;
}

export interface AuthServiceDeps {
  prisma: PrismaClient;
  /** IP klien, diekstrak dari header atau connection. */
  clientIp: (req: express.Request) => string;
}

export function createAuthService({ prisma, clientIp }: AuthServiceDeps) {
  return {
    async login(input: LoginInput, req: express.Request) {
      const email = input.email.toLowerCase().trim();
      const ip = clientIp(req);
      const failures = getFailures(ip, email);
      if (failures >= MAX_LOGIN_ATTEMPTS) {
        throw rateLimitedError();
      }

      const staff = await prisma.staff.findUnique({ where: { email } });
      if (!staff) {
        recordFailure(ip, email);
        throw AppError.unauthorized('INVALID_CREDENTIALS', 'Email atau kata sandi salah');
      }

      const passwordValid = await verifyPassword(staff.passwordHash, input.password);
      if (!passwordValid) {
        recordFailure(ip, email);
        throw AppError.unauthorized('INVALID_CREDENTIALS', 'Email atau kata sandi salah');
      }

      if (!staff.active) {
        throw AppError.forbidden('STAFF_INACTIVE', 'Akun staf tidak aktif');
      }

      // Login berhasil: reset penghitung kegagalan.
      attempts.delete(rateKey(ip, email));

      // Buat sesi baru (sesi lama tetap hidup sampai kedaluwarsa).
      const { token, sessionId, expiresAt } = await createSession(prisma, staff.id);

      // Buat token CSRF baru untuk dikirim lewat cookie.
      const csrfToken = createCsrfToken();

      return {
        staff: {
          id: staff.id,
          name: staff.name,
          email: staff.email,
          roles: staff.roles as string[],
          active: staff.active,
          createdAt: staff.createdAt,
        },
        session: { sessionId, expiresAt },
        token, // dikirim lewat Set-Cookie sid oleh handler
        csrfToken, // dikirim lewat Set-Cookie csrf oleh handler
      };
    },

    async logout(tokenHash: string) {
      await revokeSession(prisma, tokenHash);
    },

    async me(tokenHash: string) {
      const session = await prisma.session.findUnique({
        where: { id: tokenHash },
        include: { staff: true },
      });
      if (!session || session.expiresAt < new Date() || !session.staff.active) {
        throw AppError.unauthorized('SESSION_EXPIRED', 'Sesi sudah berakhir, silakan masuk lagi');
      }
      return {
        staff: {
          id: session.staff.id,
          name: session.staff.name,
          email: session.staff.email,
          roles: session.staff.roles as string[],
          active: session.staff.active,
          createdAt: session.staff.createdAt,
        },
        session: {
          sessionId: session.id,
          expiresAt: session.expiresAt,
          issuedAt: session.createdAt,
        },
      };
    },

    async resetPassword(staffId: number, newPassword: string) {
      const hash = await hashPassword(newPassword);
      await prisma.staff.update({ where: { id: staffId }, data: { passwordHash: hash } });
      await revokeAllSessionsForStaff(prisma, staffId);
    },
  };
}
