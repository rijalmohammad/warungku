import type { NextFunction, Request, Response } from 'express';
import type { Role } from '@warungku/shared';
import { AppError } from '../http/errors.js';

/**
 * Middleware RBAC. Memeriksa apakah staf memegang salah satu peran yang
 * diperlukan. `requiredRoles` kosong = semua staf terautentikasi boleh.
 * Peran yang tidak mencukupi → `403 FORBIDDEN`.
 */
export function rbac(requiredRoles: Role[] = []) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const staff = res.locals.staff;
    if (!staff) {
      return next(AppError.unauthorized('UNAUTHENTICATED', 'Silakan masuk terlebih dahulu'));
    }
    if (
      requiredRoles.length === 0 ||
      staff.roles.some((r: string) => requiredRoles.includes(r as Role))
    ) {
      return next();
    }
    return next(AppError.forbidden('FORBIDDEN', 'Anda tidak memiliki akses untuk tindakan ini'));
  };
}
