import { describe, expect, it } from 'vitest';
import { ModuleRegistry, orderByRequires } from '../../../src/platform/registry/registry.js';
import type { FeatureModule, ModuleId } from '../../../src/platform/registry/types.js';

const module = (id: ModuleId, requires?: FeatureModule['requires']): FeatureModule => ({
  id,
  ...(requires ? { requires } : {}),
});

describe('registri modul', () => {
  it('menolak modul dengan id ganda', () => {
    const registry = new ModuleRegistry();
    registry.register(module('menuCategories'));
    expect(() => registry.register(module('menuCategories'))).toThrow('Modul ganda');
  });

  it('mengurutkan dependensi sebelum modul yang membutuhkannya', () => {
    const ordered = orderByRequires([
      module('qrSelfOrder', ['tableManagement']),
      module('tableManagement'),
    ]);

    expect(ordered.map((item) => item.id)).toEqual(['tableManagement', 'qrSelfOrder']);
  });

  it('menolak dependensi yang tidak aktif', () => {
    expect(() => orderByRequires([module('qrSelfOrder', ['tableManagement'])])).toThrow(
      'membutuhkan tableManagement yang tidak aktif',
    );
  });

  it('menolak siklus dependensi', () => {
    expect(() =>
      orderByRequires([
        module('qrSelfOrder', ['tableManagement']),
        module('tableManagement', ['qrSelfOrder']),
      ]),
    ).toThrow('Siklus dependensi');
  });
});
