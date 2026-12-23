import { z } from 'zod';

/**
 * Skema file konfigurasi produk (ARCHITECTURE.md §7.2).
 * Pesan sengaja berbahasa Indonesia karena pesan ini tampil saat boot dan,
 * untuk sebagian, diteruskan ke klien lewat GET /api/config.
 */

const channelSchema = z.enum(['DINE_IN', 'TAKEAWAY', 'DELIVERY'], {
  errorMap: () => ({ message: 'channel harus DINE_IN, TAKEAWAY, atau DELIVERY' }),
});

const paymentMethodSchema = z.enum(['CASH', 'QRIS', 'BANK_TRANSFER'], {
  errorMap: () => ({ message: 'paymentMethod harus CASH, QRIS, atau BANK_TRANSFER' }),
});

const paymentTimingSchema = z.enum(['PAY_FIRST', 'PAY_LATER'], {
  errorMap: () => ({ message: 'paymentTiming harus PAY_FIRST atau PAY_LATER' }),
});

const localeSchema = z.enum(['id', 'en'], {
  errorMap: () => ({ message: 'language harus id atau en' }),
});

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export { isTimeZone };

const loyaltySchema = z
  .object({
    rupiahPerPoint: z
      .number()
      .int()
      .min(1_000, { message: 'rupiahPerPoint harus 1000–100000' })
      .max(100_000, { message: 'rupiahPerPoint harus 1000–100000' }),
    pointValue: z
      .number()
      .int()
      .min(1, { message: 'pointValue harus 1–1000' })
      .max(1_000, { message: 'pointValue harus 1–1000' }),
    maxRedeemPercent: z
      .number()
      .int()
      .min(1, { message: 'maxRedeemPercent harus 1–50' })
      .max(50, { message: 'maxRedeemPercent harus 1–50' }),
  })
  .strict();

const featuresSchema = z
  .object({
    menuCategories: z.boolean(),
    itemOptions: z.boolean(),
    channels: z.array(channelSchema).min(1, { message: 'channels minimal berisi satu kanal' }),
    tableManagement: z.boolean(),
    qrSelfOrder: z.boolean(),
    kitchenDisplay: z.boolean(),
    paymentMethods: z
      .array(paymentMethodSchema)
      .min(1, { message: 'paymentMethods minimal berisi satu metode' }),
    paymentTiming: paymentTimingSchema,
    loyaltyPoints: z.boolean(),
    csvExport: z.boolean(),
    language: localeSchema,
  })
  .strict();

export const productConfigSchema = z
  .object({
    product: z
      .string()
      .trim()
      .min(1, { message: 'product wajib diisi' })
      .max(80, { message: 'product maksimum 80 karakter' }),
    version: z.literal(1, { message: 'version harus 1' }),
    outletTz: z
      .string()
      .min(1, { message: 'outletTz wajib diisi' })
      .refine(isTimeZone, { message: 'outletTz bukan zona waktu yang dikenal' })
      .optional(),
    features: featuresSchema,
    loyalty: loyaltySchema.optional(),
  })
  .strict()
  .superRefine((config, ctx) => {
    if (!config.features.paymentMethods.includes('CASH')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['features', 'paymentMethods'],
        message: 'paymentMethods harus memuat CASH',
      });
    }

    if (new Set(config.features.channels).size !== config.features.channels.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['features', 'channels'],
        message: 'channels tidak boleh memuat kanal ganda',
      });
    }

    if (new Set(config.features.paymentMethods).size !== config.features.paymentMethods.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['features', 'paymentMethods'],
        message: 'paymentMethods tidak boleh memuat metode ganda',
      });
    }

    if (config.loyalty && !config.features.loyaltyPoints) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['loyalty'],
        message: 'loyalty hanya boleh ada bila loyaltyPoints = true',
      });
    }
  });

export type ParsedProductConfig = z.infer<typeof productConfigSchema>;
