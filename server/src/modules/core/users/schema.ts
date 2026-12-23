import { z } from 'zod';

const roleSchema = z.enum(['OWNER', 'CASHIER', 'KITCHEN']);

export const createUserSchema = z.object({
  name: z.string().min(1).max(80),
  email: z.string().email().min(1).toLowerCase(),
  password: z.string().min(8).max(72),
  roles: z
    .array(roleSchema)
    .min(1)
    .max(3)
    .refine((roles) => new Set(roles).size === roles.length, {
      message: 'Peran tidak boleh duplikat',
    }),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

export const patchUserSchema = z
  .object({
    name: z.string().min(1).max(80).optional(),
    email: z.string().email().toLowerCase().optional(),
    password: z.string().min(8).max(72).optional(),
    roles: z.array(roleSchema).min(1).max(3).optional(),
    active: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.email !== undefined ||
      data.password !== undefined ||
      data.roles !== undefined ||
      data.active !== undefined,
    { message: 'Minimal satu field wajib diisi' },
  );

export type PatchUserInput = z.infer<typeof patchUserSchema>;
