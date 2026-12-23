import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';
import { loadProductConfig } from '../src/platform/config/loader.js';

const prisma = new PrismaClient();

/**
 * Seed idempoten (ARCHITECTURE.md §8.7): satu outlet, satu pemilik awal,
 * tiga meja. Menjalankan ulang tidak menggandakan baris dan tidak mereset
 * kata sandi pemilik yang sudah ada.
 */
async function main(): Promise<void> {
  const configPath = path.resolve(
    process.env.PRODUCT_CONFIG_PATH ?? 'config/products/kafe-dinein.json',
  );
  const config = loadProductConfig(configPath, { outletTz: process.env.OUTLET_TZ });

  const ownerEmail = (process.env.OWNER_EMAIL ?? 'owner@warungku.local').trim().toLowerCase();
  const ownerName = process.env.OWNER_NAME ?? 'Pemilik Warung';
  const ownerPassword = process.env.OWNER_PASSWORD ?? 'warungku123';

  if (!process.env.OWNER_PASSWORD) {
    console.warn(
      'PERINGATAN: OWNER_PASSWORD tidak diisi; memakai kata sandi contoh "warungku123". ' +
        'Ganti sebelum dipakai di luar tutorial.',
    );
  }

  await prisma.outlet.upsert({
    where: { id: 1 },
    create: {
      id: 1,
      name: config.product,
      timezone: config.outletTz,
    },
    update: {
      timezone: config.outletTz,
    },
  });

  const existingOwner = await prisma.staff.findUnique({ where: { email: ownerEmail } });
  if (existingOwner) {
    await prisma.staff.update({
      where: { email: ownerEmail },
      data: { name: ownerName, roles: ['OWNER'], active: true },
    });
  } else {
    await prisma.staff.create({
      data: {
        name: ownerName,
        email: ownerEmail,
        passwordHash: await argon2.hash(ownerPassword, { type: argon2.argon2id }),
        roles: ['OWNER'],
      },
    });
  }

  const tableSeats: Record<number, number> = { 1: 2, 2: 4, 3: 4 };
  for (const number of [1, 2, 3]) {
    await prisma.diningTable.upsert({
      where: { number },
      create: {
        number,
        seats: tableSeats[number] ?? 4,
        qrToken: randomBytes(16).toString('hex'),
      },
      update: {},
    });
  }

  if (config.loyalty) {
    const settings: Array<[string, number]> = [
      ['loyalty.rupiahPerPoint', config.loyalty.rupiahPerPoint],
      ['loyalty.pointValue', config.loyalty.pointValue],
      ['loyalty.maxRedeemPercent', config.loyalty.maxRedeemPercent],
    ];
    for (const [key, value] of settings) {
      await prisma.setting.upsert({
        where: { key },
        create: { key, value },
        update: {},
      });
    }
  }

  console.log(
    `Seed selesai: ${config.product} · pemilik ${ownerEmail} · 3 meja · ` +
      `${config.loyalty ? 'pengaturan poin disiapkan' : 'tanpa loyalitas'}`,
  );
}

main()
  .catch((error: unknown) => {
    console.error('Seed gagal:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
