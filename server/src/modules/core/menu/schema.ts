import { z } from 'zod';

export const createMenuItemSchema = z.object({
  name: z.string().min(1).max(80),
  price: z.number().int().min(0).max(10_000_000),
  description: z.string().max(280).nullable().optional(),
  photoUrl: z.string().max(500).url().nullable().optional(),
  soldOut: z.boolean().optional(),
  categoryId: z.number().int().positive().nullable().optional(),
});

export type CreateMenuItemInput = z.infer<typeof createMenuItemSchema>;

export const patchMenuItemSchema = z
  .object({
    name: z.string().min(1).max(80).optional(),
    price: z.number().int().min(0).max(10_000_000).optional(),
    description: z.string().max(280).nullable().optional(),
    photoUrl: z.string().max(500).url().nullable().optional(),
    soldOut: z.boolean().optional(),
    categoryId: z.number().int().positive().nullable().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.price !== undefined ||
      data.description !== undefined ||
      data.photoUrl !== undefined ||
      data.soldOut !== undefined ||
      data.categoryId !== undefined,
    { message: 'Minimal satu field wajib diisi' },
  );

export type PatchMenuItemInput = z.infer<typeof patchMenuItemSchema>;

export const menuItemQuerySchema = z.object({
  categoryId: z
    .string()
    .transform((val) => (val ? Number(val) : undefined))
    .optional(),
  q: z.string().max(80).optional(),
  includeSoldOut: z
    .string()
    .transform((val) => val !== 'false')
    .default('true')
    .optional(),
  includeDeleted: z
    .string()
    .transform((val) => val === 'true')
    .optional(),
});

export type MenuItemQuery = z.infer<typeof menuItemQuerySchema>;
