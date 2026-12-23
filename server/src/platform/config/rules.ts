import type { ValidatedProductConfig } from './types.js';

/**
 * Aturan lintas-field C1–C4 (ARCHITECTURE.md §7.2). Setiap aturan adalah
 * fungsi murni agar mudah diuji dan pesannya bisa menyebut ID aturan.
 */

export interface ConfigRule {
  id: 'C1' | 'C2' | 'C3' | 'C4';
  message: string;
  test: (config: ValidatedProductConfig) => boolean;
}

export interface ConfigViolation {
  id: ConfigRule['id'];
  message: string;
}

export const RULES: readonly ConfigRule[] = [
  {
    id: 'C1',
    message: 'Makan di Tempat membutuhkan Manajemen Meja',
    test: (config) =>
      !config.features.channels.includes('DINE_IN') || config.features.tableManagement,
  },
  {
    id: 'C2',
    message: 'Pesan Mandiri QR membutuhkan Makan di Tempat',
    test: (config) =>
      !config.features.qrSelfOrder ||
      (config.features.channels.includes('DINE_IN') && config.features.tableManagement),
  },
  {
    id: 'C3',
    message: 'Bayar di Akhir membutuhkan Makan di Tempat',
    test: (config) =>
      config.features.paymentTiming !== 'PAY_LATER' || config.features.channels.includes('DINE_IN'),
  },
  {
    id: 'C4',
    message: 'Pesan Antar tidak boleh bersama Bayar di Akhir',
    test: (config) =>
      !(
        config.features.channels.includes('DELIVERY') &&
        config.features.paymentTiming === 'PAY_LATER'
      ),
  },
];

/** Mengembalikan semua pelanggaran, bukan hanya yang pertama. */
export function validateRules(config: ValidatedProductConfig): ConfigViolation[] {
  return RULES.filter((rule) => !rule.test(config)).map(({ id, message }) => ({ id, message }));
}
