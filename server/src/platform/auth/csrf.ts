import { randomBytes } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../http/errors.js';

const UNSAFE_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

/** Buat token CSRF acak 32 byte (dibaca JS, tidak HttpOnly). */
export function createCsrfToken(): string {
  return randomBytes(32).toString('hex');
}

/**
 * Middleware CSRF. Dikenakan hanya pada permintaan tulis yang membawa cookie `sid`.
 * - `POST /api/auth/login` dikecualikan (mounted sebelum authRequired).
 * - Seluruh `/api/public/*` dikecualikan (tidak memakai cookie).
 * - Header `X-CSRF-Token` harus sama dengan cookie `csrf`.
 * - Gagal → `403 CSRF_INVALID`.
 */
export function csrfMiddleware() {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!UNSAFE_METHODS.has(req.method)) return next();
    if (!req.signedCookies?.sid && !req.cookies?.sid) return next();

    const headerToken = req.header('x-csrf-token');
    const cookieToken = req.cookies?.csrf;
    if (!headerToken || !cookieToken || headerToken !== cookieToken) {
      return next(AppError.forbidden('CSRF_INVALID', 'Token CSRF tidak valid'));
    }
    next();
  };
}
