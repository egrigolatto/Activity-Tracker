import { Pool } from "@neondatabase/serverless";

// Acceso directo a Neon SOLO desde el harness e2e (contexto Node de Playwright,
// nunca desde la app). Convención: todo dato de test usa el prefijo "e2e".
try {
  process.loadEnvFile(".env.local");
} catch {
  // en CI las vars vienen del entorno
}

let pool: Pool | undefined;

function db(): Pool {
  if (!pool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL requerida para e2e");
    pool = new Pool({ connectionString: url });
  }
  return pool;
}

/** Deja libre la ventana del rate limiter (127.0.0.1 comparte IP en local). */
export async function resetRateLimits(): Promise<void> {
  await db().query("DELETE FROM rate_limits");
}

export async function bumpSessionVersion(email: string): Promise<void> {
  await db().query(
    "UPDATE users SET session_version = session_version + 1 WHERE email = $1",
    [email],
  );
}

/** Barrido total de datos de test (teardown). */
export async function cleanupE2eData(): Promise<void> {
  await db().query("DELETE FROM rate_limits WHERE key LIKE '%e2e-%'");
  await db().query("DELETE FROM users WHERE email LIKE 'e2e-%'");
}

export async function closeE2eDb(): Promise<void> {
  await pool?.end();
  pool = undefined;
}

export const E2E_PASSWORD = "e2ePassSeguro1";

/** Usuario de test con password (hash argon2id) listo para loguear. */
export async function createTestUser(
  email: string,
  password = E2E_PASSWORD,
): Promise<void> {
  const argon2 = await import("@node-rs/argon2");
  const hash = await argon2.hash(password, {
    algorithm: 2,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
  await db().query(
    "INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3)",
    [email, hash, "E2E Tester"],
  );
}

export async function deleteTestUser(email: string): Promise<void> {
  await db().query("DELETE FROM users WHERE email = $1", [email]);
}

/**
 * Crea un token de reset válido directamente en BD (devuelve el crudo, como lo
 * haría el email). Evita depender de Resend en el e2e; el envío y el servicio
 * de reset ya tienen sus propios tests.
 */
export async function seedResetToken(email: string): Promise<string> {
  const nodeCrypto = await import("node:crypto");
  const raw = nodeCrypto.randomBytes(32).toString("base64url");
  const hash = nodeCrypto.createHash("sha256").update(raw).digest("hex");
  const user = await db().query("SELECT id FROM users WHERE email = $1", [
    email,
  ]);
  if (user.rows.length === 0) throw new Error(`usuario ${email} inexistente`);
  await db().query(
    "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '30 minutes')",
    [user.rows[0].id, hash],
  );
  return raw;
}
