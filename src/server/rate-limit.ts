import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";

// Rate limiting por BD (D-29): ventana fija, upsert atómico (sin TOCTOU entre
// leer y escribir, seguro con instancias serverless concurrentes).
// Calibración a revisar con uso real (P-04).

export type RateAction = "register" | "login" | "reset" | "mcp_write";

export const RATE_LIMITS: Record<
  RateAction,
  { limit: number; windowMin: number }
> = {
  register: { limit: 5, windowMin: 15 },
  login: { limit: 5, windowMin: 15 },
  reset: { limit: 3, windowMin: 30 },
  mcp_write: { limit: 30, windowMin: 15 },
};

export type RateResult =
  { ok: true; remaining: number } | { ok: false; retryAfterSec: number };

/**
 * Registra un intento y dice si sigue permitido.
 * identifier: IP para register/login; email para reset (D-29); id del token
 * para escrituras MCP.
 */
export async function consumeRateLimit(
  action: RateAction,
  identifier: string,
  // Sobrescribible solo en tests (determinismo); producción usa RATE_LIMITS.
  config?: { limit: number; windowMin: number },
): Promise<RateResult> {
  const { limit, windowMin } = config ?? RATE_LIMITS[action];
  const key = `${action}:${identifier}`;

  const { rows } = await getDb().execute<{
    count: number;
    windowStartedAt: string | Date;
  }>(sql`
    INSERT INTO rate_limits (key, count, window_started_at)
    VALUES (${key}, 1, now())
    ON CONFLICT (key) DO UPDATE SET
      count = CASE
        WHEN rate_limits.window_started_at < now() - make_interval(mins => ${windowMin})
        THEN 1
        ELSE rate_limits.count + 1
      END,
      window_started_at = CASE
        WHEN rate_limits.window_started_at < now() - make_interval(mins => ${windowMin})
        THEN now()
        ELSE rate_limits.window_started_at
      END
    RETURNING count, window_started_at AS "windowStartedAt"
  `);
  const row = rows[0] ?? { count: 0, windowStartedAt: new Date() };
  const windowStart =
    row.windowStartedAt instanceof Date
      ? row.windowStartedAt
      : new Date(row.windowStartedAt);

  const count = Number(row.count);
  if (count <= limit) {
    // purga oportunista (~5%): borra ventanas caducadas hace dos ciclos
    if (Math.random() < 0.05) await purgeExpiredRateWindows().catch(() => {});
    return { ok: true, remaining: limit - count };
  }

  const retryAfterSec = Math.max(
    1,
    Math.ceil((windowStart.getTime() + windowMin * 60_000 - Date.now()) / 1000),
  );
  return { ok: false, retryAfterSec };
}

/** Elimina filas cuya ventana venció hace ≥2 ciclos (mantiene la tabla chica). */
export async function purgeExpiredRateWindows(windowMin = 15): Promise<number> {
  const res = await getDb().execute(sql`
    DELETE FROM rate_limits
    WHERE window_started_at < now() - make_interval(mins => ${windowMin * 2})
  `);
  return res.rowCount ?? 0;
}
