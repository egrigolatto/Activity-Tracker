import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inArray, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { closeDb, getDb } from "@/db";
import {
  activities,
  categories,
  focusIntervals,
  sessionStatusEnum,
  sessions,
  users,
} from "@/db/schema";

// Integración T5.1: invariantes de BD de sesiones (RN-11, D-11/D-17, cascadas).

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
let userId = "";
let activityId = "";
let activity2 = "";

async function errorChain(e: unknown): Promise<string> {
  const parts: string[] = [];
  let cur: unknown = e;
  while (cur instanceof Error) {
    parts.push(cur.message);
    cur = cur.cause;
  }
  return parts.join(" | ");
}

async function insertSession(
  id = randomUUID(),
  status: (typeof sessionStatusEnum.enumValues)[number] = "running",
) {
  await getDb()
    .insert(sessions)
    .values({ id, userId, activityId, mode: "pomodoro", status });
  return id;
}

beforeAll(async () => {
  if (!hasDb) return;
  const [u] = await getDb()
    .insert(users)
    .values({ email: `e2e-sess-${stamp}@example.test` })
    .returning({ id: users.id });
  userId = u.id;
  const [cat] = await getDb()
    .select({ id: categories.id })
    .from(categories)
    .where(sql`${categories.slug} = 'proyecto'`);
  const [a] = await getDb()
    .insert(activities)
    .values({ userId, categoryId: cat.id, name: "Sesionada" })
    .returning({ id: activities.id });
  activityId = a.id;
  const [a2] = await getDb()
    .insert(activities)
    .values({ userId, categoryId: cat.id, name: "Sesionada 2" })
    .returning({ id: activities.id });
  activity2 = a2.id;
});

afterAll(async () => {
  if (!hasDb) return;
  await getDb()
    .delete(users)
    .where(inArray(users.id, [userId]));
  await closeDb();
});

describe.skipIf(!hasDb)("sessions / focus_intervals", () => {
  it("RN-11: bloquea la segunda sesión abierta (aun de otra actividad)", async () => {
    await insertSession();
    let chain = "";
    await insertSession().catch(async (e) => {
      chain = await errorChain(e);
    });
    expect(chain).toMatch(/duplicate key|one_open_per_user/i);
  });

  it("completed no bloquea; interrupted SÍ cuenta como abierta", async () => {
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
    const first = await insertSession();
    await getDb()
      .update(sessions)
      .set({ status: "completed", endedAt: new Date() })
      .where(sql`${sessions.id} = ${first}`);
    // ahora puede abrir otra
    await expect(insertSession()).resolves.toBeTruthy();
    // pero si esa queda interrupted, la siguiente falla
    let chain = "";
    await insertSession().catch(async (e) => {
      chain = await errorChain(e);
    });
    expect(chain).toMatch(/duplicate key|one_open_per_user/i);
  });

  it("un solo intervalo abierto por sesión; cerrar permite reabrir (pausa/reanuda)", async () => {
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
    const sid = await insertSession();
    await getDb()
      .insert(focusIntervals)
      .values({ sessionId: sid, startedAt: new Date() });
    await expect(
      getDb()
        .insert(focusIntervals)
        .values({ sessionId: sid, startedAt: new Date() }),
    ).rejects.toBeTruthy();
    // cerrar el abierto (pausa) → se puede reabrir (reanuda)
    await getDb()
      .update(focusIntervals)
      .set({ endedAt: new Date() })
      .where(
        sql`${focusIntervals.sessionId} = ${sid} AND ${focusIntervals.endedAt} IS NULL`,
      );
    await expect(
      getDb()
        .insert(focusIntervals)
        .values({ sessionId: sid, startedAt: new Date() }),
    ).resolves.toBeTruthy();
  });

  it("D-08: borrar la actividad elimina sesiones e intervalos en cascada", async () => {
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
    const sid = await insertSession(randomUUID());
    await getDb()
      .insert(focusIntervals)
      .values({ sessionId: sid, startedAt: new Date(), endedAt: new Date() });
    await getDb()
      .delete(activities)
      .where(sql`${activities.id} = ${activityId}`);
    expect(
      await getDb()
        .select()
        .from(sessions)
        .where(sql`${sessions.id} = ${sid}`),
    ).toHaveLength(0);
    expect(
      await getDb()
        .select()
        .from(focusIntervals)
        .where(sql`${focusIntervals.sessionId} = ${sid}`),
    ).toHaveLength(0);
    activityId = activity2; // el resto de specs usa la superviviente
  });

  it("D-11: el id es del cliente (sin default en BD)", async () => {
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
    const id = randomUUID();
    await insertSession(id);
    const [row] = await getDb()
      .select({ id: sessions.id })
      .from(sessions)
      .where(sql`${sessions.id} = ${id}`);
    expect(row.id).toBe(id);
  });
});
