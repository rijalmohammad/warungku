import type { Router } from 'express';

/**
 * Kontrak modul fitur (ARCHITECTURE.md §6.2). Modul inti memakai id `core.*`;
 * modul opsional memakai FeatureId. Route hanya dipasang bila fitur aktif.
 */

export type FeatureId =
  | 'menuCategories'
  | 'itemOptions'
  | 'tableManagement'
  | 'qrSelfOrder'
  | 'kitchenDisplay'
  | 'loyaltyPoints'
  | 'csvExport';

export type ModuleId = FeatureId | `core.${string}`;

export interface FeatureModule {
  id: ModuleId;
  /** Fitur lain yang harus aktif lebih dulu (mis. qrSelfOrder → tableManagement). */
  requires?: FeatureId[];
  /** Route yang hanya dipasang jika fitur aktif. */
  router?: (ctx: unknown) => Router;
  /** Komponen UI yang dikirim ke frontend lewat GET /api/config. */
  screens?: unknown[];
  i18n?: Record<string, Record<string, string>>;
  onStart?: (ctx: unknown) => void;
}
