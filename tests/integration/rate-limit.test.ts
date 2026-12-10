import { afterAll, describe, expect, it } from "vitest";
import { like } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { closeDb, getDb } from "@/db";
import { rateLimits } from "@/db/schema";
import { consumeRateLimit, purgeExpiredRateWindows } from "@/server/rate-limit";

// Integración T2.5: ventana fija atómica por clave, contra Neon real.

const hasDb = Boolean(process.env.DATABASE_URL);
const id = () => `t25-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

afterAll(async () => {
  if (!hasDb) return;
  await getDb().delete(rateLimits).where(like(rateLimits.key, "%t25-%"));
  await closeDb();
});

describe.skipIf(!hasDb)("consumeRateLimit", () => {
  it("permite hasta el límite y luego bloquea con retryAfter", async () => {
    const ident = id();
    const r1 = await consumeRateLimit("login", ident, {
      limit: 2,
      windowMin: 15,
    });
    const r2 = await consumeRateLimit("login", ident, {
      limit: 2,
      windowMin: 15,
    });
    expect(r1.ok && r2.ok).toBe(true);
    if (r1.ok) expect(r1.remaining).toBe(1);

    const r3 = await consumeRateLimit("login", ident, {
      limit: 2,
      windowMin: 15,
    });
    expect(r3.ok).toBe(false);
    if (!r3.ok) expect(r3.retryAfterSec).toBeGreaterThan(0);
  });

  it("identificadores y acciones son independientes entre sí", async () => {
    const a = id();
    const b = id();
    expect(
      (await consumeRateLimit("login", a, { limit: 1, windowMin: 15 })).ok,
    ).toBe(true);
    expect(
      (await consumeRateLimit("login", a, { limit: 1, windowMin: 15 })).ok,
    ).toBe(false);
    // otro IP y otra acción con el mismo IP: libres
    expect(
      (await consumeRateLimit("login", b, { limit: 1, windowMin: 15 })).ok,
    ).toBe(true);
    expect(
      (await consumeRateLimit("register", a, { limit: 1, windowMin: 15 })).ok,
    ).toBe(true);
  });

  it("ventana caducada reinicia el contador", async () => {
    const ident = id();
    await consumeRateLimit("login", ident, { limit: 1, windowMin: 15 });
    expect(
      (await consumeRateLimit("login", ident, { limit: 1, windowMin: 15 })).ok,
    ).toBe(false);
    // retroceder la ventana artificialmente (simula paso del tiempo)
    await getDb().execute(
      sql`UPDATE rate_limits SET window_started_at = now() - interval '20 minutes' WHERE key = ${`login:${ident}`}`,
    );
    expect(
      (await consumeRateLimit("login", ident, { limit: 1, windowMin: 15 })).ok,
    ).toBe(true);
  });

  it("purgeExpiredRateWindows borra solo ventanas viejas", async () => {
    const ident = id();
    await consumeRateLimit("login", ident, { limit: 5, windowMin: 1 });
    await getDb().execute(
      sql`UPDATE rate_limits SET window_started_at = now() - interval '10 minutes' WHERE key = ${`login:${ident}`}`,
    );
    const purged = await purgeExpiredRateWindows(1); // umbral 2×1min
    expect(purged).toBeGreaterThanOrEqual(1);
    const left = await getDb()
      .select({ k: rateLimits.key })
      .from(rateLimits)
      .where(sql`${rateLimits.key} = ${`login:${ident}`}`);
    expect(left).toHaveLength(0);
  });
});
