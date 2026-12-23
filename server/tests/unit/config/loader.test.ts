import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ConfigError, loadProductConfig } from '../../../src/platform/config/loader.js';

const repoRoot = path.resolve(import.meta.dirname, '../../../..');
const productsDir = path.join(repoRoot, 'config/products');

let tempDir: string | undefined;

function writeConfig(config: unknown): string {
  tempDir ??= mkdtempSync(path.join(tmpdir(), 'warungku-config-'));
  const file = path.join(tempDir, `config-${Math.random().toString(16).slice(2)}.json`);
  writeFileSync(file, typeof config === 'string' ? config : JSON.stringify(config), 'utf8');
  return file;
}

function validConfig() {
  return {
    product: 'Uji',
    version: 1,
    outletTz: 'Asia/Jakarta',
    features: {
      menuCategories: false,
      itemOptions: false,
      channels: ['TAKEAWAY'],
      tableManagement: false,
      qrSelfOrder: false,
      kitchenDisplay: false,
      paymentMethods: ['CASH'],
      paymentTiming: 'PAY_FIRST',
      loyaltyPoints: false,
      csvExport: false,
      language: 'id',
    },
  };
}

function expectConfigError(file: string, expected: string): void {
  try {
    loadProductConfig(file);
  } catch (error) {
    expect(error).toBeInstanceOf(ConfigError);
    const issues = (error as ConfigError).issues;
    expect(issues.some((issue) => issue.includes(expected))).toBe(true);
    return;
  }
  throw new Error('Seharusnya melempar ConfigError');
}

afterEach(() => {
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  tempDir = undefined;
});

describe('loader konfigurasi produk', () => {
  it.each([
    ['warung-basic.json', 'Warung Basic'],
    ['kafe-dinein.json', 'Kafe Dine-in'],
    ['cloud-kitchen.json', 'Cloud Kitchen'],
  ])('memuat %s sebagai %s', (file, product) => {
    const config = loadProductConfig(path.join(productsDir, file));
    expect(config.product).toBe(product);
    expect(Object.isFrozen(config)).toBe(true);
    expect(Object.isFrozen(config.features)).toBe(true);
  });

  it('mengisi loyalitas bawaan hanya saat fitur loyalitas aktif', () => {
    const kafe = loadProductConfig(path.join(productsDir, 'kafe-dinein.json'));
    expect(kafe.loyalty).toEqual({
      rupiahPerPoint: 10_000,
      pointValue: 100,
      maxRedeemPercent: 50,
    });

    const basic = loadProductConfig(path.join(productsDir, 'warung-basic.json'));
    expect(basic.loyalty).toBeUndefined();
  });

  it('menolak file yang tidak ada', () => {
    expectConfigError(path.join(productsDir, 'tidak-ada.json'), 'Tidak dapat membaca');
  });

  it('menolak JSON rusak', () => {
    expectConfigError(writeConfig('{ "product": '), 'JSON tidak valid');
  });

  it('C1: menolak DINE_IN tanpa manajemen meja', () => {
    const config = validConfig();
    config.features.channels = ['DINE_IN'];
    expectConfigError(writeConfig(config), '[C1] Makan di Tempat membutuhkan Manajemen Meja');
  });

  it('C2: menolak QR tanpa DINE_IN', () => {
    const config = validConfig();
    config.features.qrSelfOrder = true;
    expectConfigError(writeConfig(config), '[C2] Pesan Mandiri QR membutuhkan Makan di Tempat');
  });

  it('C3: menolak bayar di akhir tanpa DINE_IN', () => {
    const config = validConfig();
    config.features.paymentTiming = 'PAY_LATER';
    expectConfigError(writeConfig(config), '[C3] Bayar di Akhir membutuhkan Makan di Tempat');
  });

  it('C4: menolak DELIVERY bersama PAY_LATER', () => {
    const config = validConfig();
    config.features.channels = ['DINE_IN', 'DELIVERY'];
    config.features.tableManagement = true;
    config.features.paymentTiming = 'PAY_LATER';
    expectConfigError(writeConfig(config), '[C4] Pesan Antar tidak boleh bersama Bayar di Akhir');
  });

  it('menolak paymentMethods tanpa CASH', () => {
    const config = validConfig();
    config.features.paymentMethods = ['QRIS'];
    expectConfigError(writeConfig(config), 'paymentMethods harus memuat CASH');
  });

  it('menolak loyalitas saat fitur loyalitas mati', () => {
    const config = {
      ...validConfig(),
      loyalty: { rupiahPerPoint: 10_000, pointValue: 100, maxRedeemPercent: 50 },
    };
    expectConfigError(writeConfig(config), 'loyalty hanya boleh ada bila loyaltyPoints = true');
  });

  it('menolak maxRedeemPercent di luar 1–50', () => {
    const config = {
      ...validConfig(),
      features: { ...validConfig().features, loyaltyPoints: true },
      loyalty: { rupiahPerPoint: 10_000, pointValue: 100, maxRedeemPercent: 80 },
    };
    expectConfigError(writeConfig(config), 'maxRedeemPercent harus 1–50');
  });

  it('menolak zona waktu yang tidak dikenal', () => {
    const config = { ...validConfig(), outletTz: 'Mars/Olympus' };
    expectConfigError(writeConfig(config), 'outletTz bukan zona waktu yang dikenal');
  });

  it('memakai OUTLET_TZ bila file tidak menyebut outletTz', () => {
    const { outletTz: _ignored, ...withoutTz } = validConfig();
    const file = writeConfig(withoutTz);

    expect(loadProductConfig(file).outletTz).toBe('Asia/Jakarta');
    expect(loadProductConfig(file, { outletTz: 'Asia/Makassar' }).outletTz).toBe('Asia/Makassar');
  });

  it('menolak OUTLET_TZ yang tidak dikenal', () => {
    const { outletTz: _ignored, ...withoutTz } = validConfig();
    const file = writeConfig(withoutTz);

    expect(() => loadProductConfig(file, { outletTz: 'Mars/Olympus' })).toThrow(
      'outletTz bukan zona waktu yang dikenal',
    );
  });
});
