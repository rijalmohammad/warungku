import pino from 'pino';

/**
 * Logger JSON ke stdout (ARCHITECTURE.md §12.4). Test memakai level `silent`
 * agar keluaran vitest tetap terbaca.
 */
export function createLogger(level = process.env.LOG_LEVEL ?? 'info'): pino.Logger {
  return pino({
    level,
    base: undefined,
    redact: {
      paths: ['req.headers.authorization', 'req.headers.cookie', 'password', '*.password'],
      censor: '[redacted]',
    },
  });
}

export const logger = createLogger();
