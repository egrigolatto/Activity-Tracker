import { hash, verify } from "@node-rs/argon2";

// Hashing de contraseñas — D-16 (argon2id) / RNF-01.
// Parámetros = baseline OWASP para argon2id: m=19 MiB, t=2, p=1.
// @node-rs/argon2 usa binarios precompilados (sin postinstall), compatible
// con el runtime Node de Vercel.
// Nota: el enum exportado es `declare const enum` (ambiente) y TS lo prohíbe
// en runtime con isolatedModules; 2 === Algorithm.Argon2id.
const ARGON2_ID = 2;

const ARGON2_OPTIONS = {
  algorithm: ARGON2_ID,
  memoryCost: 19456, // KiB
  timeCost: 2,
  parallelism: 1,
} as const;

/** Devuelve el hash PHC completo ($argon2id$...); nunca loguear su salida. */
export async function hashPassword(plain: string): Promise<string> {
  return hash(plain, ARGON2_OPTIONS);
}

/**
 * true solo si plain coincide con stored.
 * `null/undefined` cubre cuentas Google puras (D-24): sin contraseña → sin match.
 * Nunca lanza: hashes corruptos o ilegibles se tratan como no verificado.
 */
export async function verifyPassword(
  stored: string | null | undefined,
  plain: string,
): Promise<boolean> {
  if (!stored) return false;
  try {
    return await verify(stored, plain);
  } catch {
    return false;
  }
}
