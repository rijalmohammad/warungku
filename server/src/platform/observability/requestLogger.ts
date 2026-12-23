import type { NextFunction, Request, Response } from 'express';
import type { Logger } from 'pino';

/** Satu baris JSON per permintaan, dicatat saat respons selesai. */
export function requestLogger(logger: Logger) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const startedAt = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      logger.info({
        requestId: res.locals.requestId,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Math.round(durationMs * 10) / 10,
        staffId: res.locals.staffId ?? null,
      });
    });
    next();
  };
}
