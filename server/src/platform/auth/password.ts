import argon2 from 'argon2';

/**
 * Hash kata sandi dengan argon2id (NFR-06). Hash disimpan di database,
 * kata sandi mentah tidak pernah kembali ke klien.
 */
export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id });
}

/**
 * Verifikasi kata sandi terhadap hash argon2. Mengembalikan false bila hash
 * rusak atau kata sandi salah, tanpa membedakan alasan.
 */
export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}
