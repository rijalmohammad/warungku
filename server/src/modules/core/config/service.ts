import type { PrismaClient } from '@prisma/client';
import type { ValidatedProductConfig } from '../../../platform/config/types.js';

export interface ScreenContribution {
  path: string;
  roles: string[];
  navKey: string;
}

/**
 * F2 menyediakan layar yang relevan pada fase ini. Layar diturunkan dari
 * modul yang aktif dan difilter menurut peran staf yang meminta.
 */
const SCREENS: readonly ScreenContribution[] = [
  { path: '/login', roles: [], navKey: 'nav.login' },
  { path: '/menu', roles: ['OWNER'], navKey: 'nav.menu' },
  { path: '/staff', roles: ['OWNER'], navKey: 'nav.staff' },
];

export function createConfigService({
  prisma,
  config,
}: {
  prisma: PrismaClient;
  config: ValidatedProductConfig;
}) {
  return {
    async getConfig(staffRoles: string[]) {
      const outlet = await prisma.outlet.findUnique({ where: { id: 1 } });

      const screens = SCREENS.filter((screen) =>
        screen.roles.length === 0 ? true : staffRoles.some((role) => screen.roles.includes(role)),
      );

      return {
        product: config.product,
        timezone: config.outletTz,
        locale: config.features.language,
        features: config.features,
        loyalty: config.features.loyaltyPoints ? (config.loyalty ?? null) : null,
        outlet: outlet
          ? {
              id: outlet.id,
              name: outlet.name,
              address: outlet.address ?? null,
              qrisImage: outlet.qrisImage ?? null,
              bankAccount: outlet.bankAccount ?? null,
              timezone: outlet.timezone,
              updatedAt: outlet.updatedAt,
            }
          : null,
        screens,
      };
    },
  };
}
