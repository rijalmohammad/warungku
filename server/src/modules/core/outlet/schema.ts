import { z } from 'zod';

export const patchOutletSchema = z
  .object({
    name: z.string().min(1).max(80).optional(),
    address: z.string().max(200).nullable().optional(),
  })
  .refine((data) => data.name !== undefined || data.address !== undefined, {
    message: 'Minimal satu field wajib diisi',
  });

export type PatchOutletInput = z.infer<typeof patchOutletSchema>;
