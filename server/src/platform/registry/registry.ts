import type { FeatureModule } from './types.js';

export class ModuleRegistry {
  private readonly modules = new Map<string, FeatureModule>();

  register(module: FeatureModule): void {
    if (this.modules.has(module.id)) {
      throw new Error(`Modul ganda terdaftar: ${module.id}`);
    }
    this.modules.set(module.id, module);
  }

  get(id: string): FeatureModule | undefined {
    return this.modules.get(id);
  }

  registeredIds(): string[] {
    return [...this.modules.keys()];
  }
}

/**
 * Mengurutkan modul sehingga dependensi `requires` selalu terpasang lebih
 * dulu. Gagal keras bila dependensi hilang atau ada siklus — konfigurasi
 * yang salah tidak boleh menghasilkan urutan acak.
 */
export function orderByRequires(modules: readonly FeatureModule[]): FeatureModule[] {
  const byId = new Map(modules.map((module) => [module.id, module]));
  const ordered: FeatureModule[] = [];
  const visiting = new Set<string>();
  const done = new Set<string>();

  const visit = (module: FeatureModule): void => {
    if (done.has(module.id)) return;
    if (visiting.has(module.id)) {
      throw new Error(`Siklus dependensi modul: ${module.id}`);
    }
    visiting.add(module.id);
    for (const requirement of module.requires ?? []) {
      const dependency = byId.get(requirement);
      if (!dependency) {
        throw new Error(`Modul ${module.id} membutuhkan ${requirement} yang tidak aktif`);
      }
      visit(dependency);
    }
    visiting.delete(module.id);
    done.add(module.id);
    ordered.push(module);
  };

  for (const module of modules) visit(module);
  return ordered;
}
