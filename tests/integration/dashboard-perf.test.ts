import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inArray, sql } from "drizzle-orm";
import { closeDb, getDb } from "@/db";
import { categories, users } from "@/db/schema";
import { getDashboardActivities } from "@/server/dashboard";

// T7.1 — verificación de rendimiento del dashboard (RNF-13): cientos de
// actividades y miles de sesiones. Semilla en bloque por SQL y se mide la
// consulta agregada real contra Neon (3 corridas, se toma la mínima).

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const ACTIVITIES = 150;
const SESSIONS_PER_ACTIVITY = 14; // 2100 sesiones / 2100 intervalos

let userId = "";

beforeAll(async () => {
  if (!hasDb) return;
  const [u] = await getDb()
    .insert(users)
    .values({ email: `e2e-perf-${stamp}@example.test` })
    .returning({ id: users.id });
  userId = u.id;
  const [cat] = await getDb()
    .select({ id: categories.id })
    .from(categories)
    .where(sql`${categories.slug} = 'proyecto'`)
    .limit(1);
  if (!cat) throw new Error("falta categoría seed");

  await getDb().execute(sql`
    INSERT INTO activities (user_id, category_id, name, created_at)
    SELECT ${userId}, ${cat.id}, 'Perf ' || g,
           now() - (g || ' minutes')::interval
    FROM generate_series(1, ${sql.raw(String(ACTIVITIES))}) g
  `);

  await getDb().execute(sql`
    WITH acts AS (
      SELECT id, user_id, row_number() OVER (ORDER BY name) AS rn
      FROM activities
      WHERE user_id = ${userId}
    )
    INSERT INTO sessions
      (id, user_id, activity_id, mode, status, started_at, last_seen_at, ended_at, comment)
    SELECT gen_random_uuid(), acts.user_id, acts.id, 'custom', 'completed',
           ts, ts, ts + interval '30 minutes', 'perf'
    FROM acts
    CROSS JOIN generate_series(1, ${sql.raw(String(SESSIONS_PER_ACTIVITY))}) g
    CROSS JOIN LATERAL (
      SELECT now() - ((g * 13 + acts.rn) || ' days')::interval
                 - interval '30 minutes' AS ts
    ) t
  `);

  await getDb().execute(sql`
    INSERT INTO focus_intervals (session_id, started_at, ended_at)
    SELECT id, started_at, ended_at FROM sessions WHERE user_id = ${userId}
  `);
});

afterAll(async () => {
  if (!hasDb) return;
  await getDb()
    .delete(users)
    .where(inArray(users.id, [userId]));
  await closeDb();
});

describe.skipIf(!hasDb)("dashboard — rendimiento (RNF-13)", () => {
  it("150 actividades × 14 sesiones: consulta agregada < 1 s", async () => {
    const now = new Date();
    // warm-up (pool/plan cache de la conexión)
    const warm = await getDashboardActivities(userId, now);
    expect(warm).toHaveLength(ACTIVITIES);

    const times: number[] = [];
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      const rows = await getDashboardActivities(userId, now);
      times.push(performance.now() - t0);
      expect(rows).toHaveLength(ACTIVITIES);
    }
    const best = Math.min(...times);

    // invariantes de la consulta bajo volumen
    const first = warm[0];
    expect(first.sessionCount).toBe(SESSIONS_PER_ACTIVITY);
    expect(first.totalMs).toBe(SESSIONS_PER_ACTIVITY * 30 * 60_000);
    // orden oldest-first: COALESCE(última sesión, created_at) ASC
    const keys = warm.map((r) => (r.lastSessionAt ?? r.createdAt).getTime());
    for (let i = 1; i < keys.length; i++) {
      expect(keys[i]).toBeGreaterThanOrEqual(keys[i - 1]);
    }

    // < 1 s percibido: la consulta (incluido el round-trip a Neon) debe quedar
    // holgadamente por debajo; umbral 1000 ms con margen para CI.
    expect(
      best,
      `consulta dashboard: ${best.toFixed(0)} ms (corridas: ${times
        .map((t) => t.toFixed(0))
        .join(", ")} ms)`,
    ).toBeLessThan(1000);
  });
});
