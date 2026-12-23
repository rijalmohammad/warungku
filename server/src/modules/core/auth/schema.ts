import { z } from 'zod';

export const loginSchema = z.object({
  email: z
    .string()
    .email({ message: 'Email tidak valid' })
    .min(1, { message: 'Email wajib diisi' }),
  password: z.string().min(1, { message: 'Kata sandi wajib diisi' }),
});

export type LoginInput = z.infer<typeof loginSchema>;
