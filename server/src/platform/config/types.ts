/**
 * Tipe turunan untuk ProductConfig. Bentuk kanonik ada di @warungku/shared;
 * modul ini hanya menegaskan bahwa config yang sudah divalidasi selalu punya
 * nilai loyalitas lengkap ketika fitur loyalitas aktif.
 */
import type { LoyaltyConfig, ProductConfig } from '@warungku/shared';

export type {
  Channel,
  Locale,
  PaymentMethod,
  PaymentTiming,
  ProductConfig,
} from '@warungku/shared';

export interface ValidatedProductConfig extends Omit<ProductConfig, 'loyalty'> {
  /** Terisi bila `features.loyaltyPoints` aktif; `undefined` bila fitur mati. */
  loyalty?: LoyaltyConfig;
}
