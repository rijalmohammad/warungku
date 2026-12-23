import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../http/errors.js';

/**
 * Middleware penegak fitur. Bila fitur tidak aktif, route seolah tidak ada
 * → `404 FEATURE_DISABLED` (tidak membocorkan keberadaan fitur).
 * Digunakan sebagai jaring pengaman pada route inti yang perilakunya
 * bervariasi menurut konfigurasi produk.
 */
export function featureGuard(featureId: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const features = res.locals.features as Record<string, boolean> | undefined;
    if (features && features[featureId] === false) {
      return next(AppError.notFound('FEATURE_DISABLED', 'Fitur tidak tersedia pada produk ini'));
    }
    next();
  };
}
