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

/** Actividades y sesiones de prueba crudas (el e2e no importa server-only). */
export async function seedActivityForUser(
  userId: string,
  name: string,
  slug = "proyecto",
): Promise<string> {
  const cat = await db().query("SELECT id FROM categories WHERE slug = $1", [
    slug,
  ]);
  const r = await db().query(
    "INSERT INTO activities (user_id, category_id, name) VALUES ($1, $2, $3) RETURNING id",
    [userId, cat.rows[0].id, name],
  );
  return r.rows[0].id as string;
}

/** Simula que el navegador estuvo muerto N minutos (D-05 e2e): atrasamos la
 * señal de vida Y el inicio del intervalo abierto (como en la realidad: la
 * fase empezó hace 2 h y ningún keepalive llegó). */
export async function backdateSessionLastSeen(
  userId: string,
  minutes: number,
): Promise<void> {
  const ago = `now() - (${minutes} || ' minutes')::interval`;
  await db().query(
    `UPDATE sessions SET last_seen_at = ${ago}
     WHERE user_id = $1 AND status = 'running'`,
    [userId],
  );
  await db().query(
    `UPDATE focus_intervals fi SET started_at = ${ago}
     FROM sessions s
     WHERE s.id = fi.session_id AND s.user_id = $1 AND fi.ended_at IS NULL`,
    [userId],
  );
}

export async function openIntervalCount(userId: string): Promise<number> {
  const r = await db().query(
    `SELECT count(*)::int AS n FROM focus_intervals fi
     JOIN sessions s ON s.id = fi.session_id
     WHERE s.user_id = $1 AND fi.ended_at IS NULL`,
    [userId],
  );
  return r.rows[0].n as number;
}

export async function lastSessionStatus(
  userId: string,
): Promise<string | null> {
  const r = await db().query(
    "SELECT status FROM sessions WHERE user_id = $1 ORDER BY started_at DESC LIMIT 1",
    [userId],
  );
  return r.rows[0]?.status ?? null;
}

export async function sessionCount(userId: string): Promise<number> {
  const r = await db().query(
    "SELECT count(*)::int AS n FROM sessions WHERE user_id = $1",
    [userId],
  );
  return r.rows[0].n as number;
}

/** Inserta una sesión completed con un solo intervalo (historial determinista). */
export async function seedCompletedSession(
  userId: string,
  activityId: string,
  opts: {
    startedAt: string;
    durationMin: number;
    comment?: string | null;
    id?: string;
  },
): Promise<string> {
  const nodeCrypto = await import("node:crypto");
  const id = opts.id ?? nodeCrypto.randomUUID();
  await db().query(
    `INSERT INTO sessions
       (id, user_id, activity_id, mode, status, started_at, last_seen_at, ended_at, comment)
     VALUES ($1, $2, $3, 'custom', 'completed', $4::timestamptz, $4::timestamptz,
             $4::timestamptz + ($5 || ' minutes')::interval, $6)`,
    [
      id,
      userId,
      activityId,
      opts.startedAt,
      String(opts.durationMin),
      opts.comment ?? null,
    ],
  );
  await db().query(
    `INSERT INTO focus_intervals (session_id, started_at, ended_at)
     VALUES ($1, $2::timestamptz, $2::timestamptz + ($3 || ' minutes')::interval)`,
    [id, opts.startedAt, String(opts.durationMin)],
  );
  return id;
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
): Promise<string> {
  const argon2 = await import("@node-rs/argon2");
  const hash = await argon2.hash(password, {
    algorithm: 2,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
  const r = await db().query(
    "INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3) RETURNING id",
    [email, hash, "E2E Tester"],
  );
  return r.rows[0].id as string;
}

export async function deleteTestUser(email: string): Promise<void> {
  await db().query("DELETE FROM users WHERE email = $1", [email]);
}

/** Actividades con antigüedades fijas para probar orden/indicadores (T4.3, D-18). */
export async function seedDashboardActivities(userId: string): Promise<void> {
  const cats = await db().query(
    "SELECT id FROM categories WHERE slug = ANY($1)",
    [["proyecto", "curso", "otro"]],
  );
  const specs: [string, number, number][] = [
    ["Antigua F4", 30, 0], // rojo
    ["Media F4", 10, 1], // amarillo
    ["Nueva F4", 1, 2], // verde
  ];
  for (const [name, days, catIdx] of specs) {
    await db().query(
      `INSERT INTO activities (user_id, category_id, name, created_at)
       VALUES ($1, $2, $3, now() - ($4 || ' days')::interval)`,
      [userId, cats.rows[catIdx].id, name, String(days)],
    );
  }
  // una pausada que NO debe aparecer (RN-06)
  await db().query(
    `INSERT INTO activities (user_id, category_id, name, status, created_at)
     VALUES ($1, $2, 'Pausada invisible', 'paused', now() - interval '40 days')`,
    [userId, cats.rows[0].id],
  );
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
