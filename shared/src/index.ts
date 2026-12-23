/**
 * Tipe kontrak bersama antara server dan web.
 * Sumber kebenaran bentuk data: docs/API.md dan docs/ARCHITECTURE.md §7.2.
 * Modul ini sengaja hanya berisi tipe — tidak ada kode runtime, sehingga bisa
 * diimpor sebagai `import type` tanpa menambah dependensi build.
 */

export type Channel = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';

export type PaymentMethod = 'CASH' | 'QRIS' | 'BANK_TRANSFER';

export type PaymentTiming = 'PAY_FIRST' | 'PAY_LATER';

export type Locale = 'id' | 'en';

export type Role = 'OWNER' | 'CASHIER' | 'KITCHEN';

export type OrderStatus = 'NEW' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED';

export type OrderOrigin = 'STAFF' | 'SELF_ORDER';

export interface LoyaltyConfig {
  /** Rupiah yang dibelanjakan untuk memperoleh satu poin. */
  rupiahPerPoint: number;
  /** Nilai rupiah satu poin saat ditukar. */
  pointValue: number;
  /** Batas potongan poin terhadap subtotal, dalam persen. */
  maxRedeemPercent: number;
}

export interface ProductFeatures {
  menuCategories: boolean;
  itemOptions: boolean;
  channels: Channel[];
  tableManagement: boolean;
  qrSelfOrder: boolean;
  kitchenDisplay: boolean;
  paymentMethods: PaymentMethod[];
  paymentTiming: PaymentTiming;
  loyaltyPoints: boolean;
  csvExport: boolean;
  language: Locale;
}

/** Isi file config/products/*.json — belum dinormalisasi untuk klien. */
export interface ProductConfig {
  product: string;
  version: 1;
  outletTz: string;
  features: ProductFeatures;
  loyalty?: LoyaltyConfig;
}

/** Layar yang dikirim ke klien pada GET /api/config (API.md §6.1). */
export interface ScreenContribution {
  path: string;
  roles: Role[];
  navKey: string;
}
