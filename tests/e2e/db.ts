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
