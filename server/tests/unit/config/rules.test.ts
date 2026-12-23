import { describe, expect, it } from 'vitest';
import type { ValidatedProductConfig } from '../../../src/platform/config/types.js';
import { validateRules } from '../../../src/platform/config/rules.js';

function config(overrides: {
  channels?: ValidatedProductConfig['features']['channels'];
  tableManagement?: boolean;
  qrSelfOrder?: boolean;
  paymentTiming?: ValidatedProductConfig['features']['paymentTiming'];
}): ValidatedProductConfig {
  return {
    product: 'Uji',
    version: 1,
    outletTz: 'Asia/Jakarta',
    features: {
      menuCategories: false,
      itemOptions: false,
      channels: overrides.channels ?? ['TAKEAWAY'],
      tableManagement: overrides.tableManagement ?? false,
      qrSelfOrder: overrides.qrSelfOrder ?? false,
      kitchenDisplay: false,
      paymentMethods: ['CASH'],
      paymentTiming: overrides.paymentTiming ?? 'PAY_FIRST',
      loyaltyPoints: false,
      csvExport: false,
      language: 'id',
    },
  };
}

describe('aturan konfigurasi C1–C4', () => {
  it('meloloskan konfigurasi P1 terkecil', () => {
    expect(validateRules(config({ channels: ['TAKEAWAY'] }))).toEqual([]);
  });

  it('meloloskan P2: DINE_IN + meja + QR + bayar di akhir', () => {
    expect(
      validateRules(
        config({
          channels: ['DINE_IN', 'TAKEAWAY'],
          tableManagement: true,
          qrSelfOrder: true,
          paymentTiming: 'PAY_LATER',
        }),
      ),
    ).toEqual([]);
  });

  it('meloloskan P3: DELIVERY + bayar di awal', () => {
    expect(
      validateRules(config({ channels: ['TAKEAWAY', 'DELIVERY'], paymentTiming: 'PAY_FIRST' })),
    ).toEqual([]);
  });

  it('C1: DINE_IN tanpa tableManagement ditolak', () => {
    const violations = validateRules(config({ channels: ['DINE_IN'], tableManagement: false }));
    expect(violations).toEqual([
      { id: 'C1', message: 'Makan di Tempat membutuhkan Manajemen Meja' },
    ]);
  });

  it('C1: DINE_IN dengan tableManagement diterima', () => {
    const violations = validateRules(config({ channels: ['DINE_IN'], tableManagement: true }));
    expect(violations.find((violation) => violation.id === 'C1')).toBeUndefined();
  });

  it('C2: QR tanpa DINE_IN ditolak', () => {
    const violations = validateRules(config({ channels: ['TAKEAWAY'], qrSelfOrder: true }));
    expect(violations).toEqual([
      { id: 'C2', message: 'Pesan Mandiri QR membutuhkan Makan di Tempat' },
    ]);
  });

  it('C3: PAY_LATER tanpa DINE_IN ditolak', () => {
    const violations = validateRules(
      config({ channels: ['TAKEAWAY'], paymentTiming: 'PAY_LATER' }),
    );
    expect(violations).toEqual([
      { id: 'C3', message: 'Bayar di Akhir membutuhkan Makan di Tempat' },
    ]);
  });

  it('C4: DELIVERY bersama PAY_LATER ditolak', () => {
    const violations = validateRules(
      config({
        channels: ['DINE_IN', 'DELIVERY'],
        tableManagement: true,
        paymentTiming: 'PAY_LATER',
      }),
    );
    expect(violations).toEqual([
      { id: 'C4', message: 'Pesan Antar tidak boleh bersama Bayar di Akhir' },
    ]);
  });
});
