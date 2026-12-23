import { readFileSync, statSync } from 'node:fs';
import type { ZodIssue } from 'zod';
import { isTimeZone, productConfigSchema } from './schema.js';
import { validateRules } from './rules.js';
import type { ValidatedProductConfig } from './types.js';

export class ConfigError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(issues.join('\n'));
    this.name = 'ConfigError';
    this.issues = issues;
  }
}

const DEFAULT_LOYALTY = {
  rupiahPerPoint: 10_000,
  pointValue: 100,
  maxRedeemPercent: 50,
} as const;

function formatIssue(issue: ZodIssue): string {
  const path = issue.path.length > 0 ? issue.path.join('.') : 'konfigurasi';
  return `${path}: ${issue.message}`;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child);
    }
  }
  return value;
}

export interface LoadOptions {
  /** Dipakai hanya bila file konfigurasi tidak menyebut `outletTz` (env OUTLET_TZ). */
  outletTz?: string;
}

/**
 * Membaca, memvalidasi skema, lalu memeriksa aturan C1–C4.
 * Semua kegagalan dilempar sebagai ConfigError berisi daftar masalah yang
 * bisa dicetak apa adanya oleh main.ts (FR-CFG-01).
 */
export function loadProductConfig(
  filePath: string,
  options: LoadOptions = {},
): ValidatedProductConfig {
  const raw = readConfigFile(filePath);
  const json = parseConfigJson(raw, filePath);
  const parsed = productConfigSchema.safeParse(json);
  if (!parsed.success) {
    throw new ConfigError(parsed.error.issues.map(formatIssue));
  }

  const outletTz = parsed.data.outletTz ?? options.outletTz ?? 'Asia/Jakarta';
  if (!isTimeZone(outletTz)) {
    throw new ConfigError([`outletTz bukan zona waktu yang dikenal: ${outletTz}`]);
  }

  const config: ValidatedProductConfig = { ...parsed.data, outletTz };
  if (config.features.loyaltyPoints && !config.loyalty) {
    config.loyalty = { ...DEFAULT_LOYALTY };
  }

  const violations = validateRules(config);
  if (violations.length > 0) {
    throw new ConfigError(violations.map((violation) => `[${violation.id}] ${violation.message}`));
  }

  return deepFreeze(config);
}

function readConfigFile(filePath: string): string {
  try {
    const stat = statSync(filePath);
    if (stat.isDirectory()) {
      throw new ConfigError([
        `Path konfigurasi adalah direktori, bukan file: ${filePath}. ` +
          `Isi PRODUCT_CONFIG_PATH dengan path file, mis. config/products/kafe-dinein.json`,
      ]);
    }
    return readFileSync(filePath, 'utf8');
  } catch (error) {
    if (error instanceof ConfigError) throw error;
    throw new ConfigError([`Tidak dapat membaca file konfigurasi: ${filePath}`]);
  }
}

function parseConfigJson(raw: string, filePath: string): unknown {
  try {
    return JSON.parse(raw);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new ConfigError([`JSON tidak valid di ${filePath}: ${detail}`]);
  }
}
