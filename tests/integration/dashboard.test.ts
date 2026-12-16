import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inArray, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { closeDb, getDb } from "@/db";
import {
  activities,
  categories,
  focusIntervals,
  sessions,
  users,
} from "@/db/schema";
import { getDashboardActivities } from "@/server/dashboard";
import { createActivity } from "@/server/activity-service";

// Integración T4.1/T5.7: orden dinámico con y sin sesiones (RN-02..06, D-18
// completo), totales efectivos, sesión en curso NO cuenta (RN-09).

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
let userId = "";
let now = new Date();

beforeAll(async () => {
  if (!hasDb) return;
  const [u] = await getDb()
    .insert(users)
    .values({ email: `e2e-dash-${stamp}@example.test` })
    .returning({ id: users.id });
  userId = u.id;
  now = new Date();
});

afterAll(async () => {
  if (!hasDb) return;
  await getDb()
    .delete(users)
    .where(inArray(users.id, [userId]));
  await closeDb();
});

describe.skipIf(!hasDb)("getDashboardActivities", () => {
  it("excluye pausadas/completadas/archivadas y ordena oldest-first", async () => {
    const made = await createActivity(userId, {
      name: "Vieja",
      categorySlug: "proyecto",
    });
    if (!made.ok) throw new Error("setup");
    const made2 = await createActivity(userId, {
      name: "Nueva",
      categorySlug: "curso",
    });
    const made3 = await createActivity(userId, {
      name: "En pausa",
      categorySlug: "otro",
    });
    if (!made2.ok || !made3.ok) throw new Error("setup");

    // retroceder fechas de creación (1 min extra evita el floor 29/30
    // por skew de ms entre el reloj del test y now() del server)
    await getDb().execute(
      sql`UPDATE activities SET created_at = now() - interval '30 days 1 minute' WHERE id = ${made.data.id}`,
    );
    await getDb().execute(
      sql`UPDATE activities SET created_at = now() - interval '2 days 1 minute' WHERE id = ${made2.data.id}`,
    );
    await getDb()
      .update(activities)
      .set({ status: "paused" })
      .where(sql`${activities.id} = ${made3.data.id}`);

    const dash = await getDashboardActivities(userId, now);
    expect(dash.map((d) => d.name)).toEqual(["Vieja", "Nueva"]); // oldest first, sin la pausada (RN-06)
    expect(dash[0].daysSinceLastActivity).toBe(30);
    // Sin sesiones el nivel es gris/none (D-13/RF-17); los días desde creación
    // se conservan para explicar el orden (RN-D2).
    expect(dash[0].level).toBe("none");
    expect(dash[1].level).toBe("none");
    expect(dash[0].lastSessionAt).toBeNull(); // F4: sin sesiones (D-18)
    expect(dash[0].totalMs).toBe(0);
  });

  it("no ve actividades de otros usuarios (RN-15)", async () => {
    const other = await getDb()
      .insert(users)
      .values({ email: `e2e-dash-x-${stamp}@example.test` })
      .returning({ id: users.id });
    const [cat] = await getDb()
      .select({ id: categories.id })
      .from(categories)
      .where(sql`${categories.slug} = 'otro'`);
    await getDb()
      .insert(activities)
      .values({ userId: other[0].id, categoryId: cat.id, name: "Ajena" });
    const dash = await getDashboardActivities(userId, now);
    expect(dash.some((d) => d.name === "Ajena")).toBe(false);
    await getDb()
      .delete(users)
      .where(inArray(users.id, [other[0].id]));
  });

  it("T5.7: ordena por última sesión (RN-02/03), suma solo completed (RN-09/13)", async () => {
    const made = await createActivity(userId, {
      name: "Joven con historia",
      categorySlug: "curso",
    });
    if (!made.ok) throw new Error("setup");
    const actId = made.data.id;
    const ts = (min: number) => new Date(now.getTime() + min * 60_000);

    const doneId = randomUUID();
    await getDb()
      .insert(sessions)
      .values({
        id: doneId,
        userId,
        activityId: actId,
        mode: "pomodoro",
        status: "completed",
        startedAt: ts(-40 * 1440 - 25),
        endedAt: ts(-40 * 1440),
        lastSeenAt: ts(-40 * 1440),
      });
    await getDb()
      .insert(focusIntervals)
      .values({
        sessionId: doneId,
        startedAt: ts(-40 * 1440 - 25),
        endedAt: ts(-40 * 1440),
      });
    // sesión RUNNING de hace un año: no cuenta (RN-09) ni ordena
    const openId = randomUUID();
    await getDb()
      .insert(sessions)
      .values({
        id: openId,
        userId,
        activityId: actId,
        mode: "custom",
        status: "running",
        startedAt: ts(-365 * 1440),
        lastSeenAt: ts(-365 * 1440),
      });
    await getDb()
      .insert(focusIntervals)
      .values({
        sessionId: openId,
        startedAt: ts(-365 * 1440),
      });

    const dash = await getDashboardActivities(userId, now);
    // creada hoy pero última sesión completed hace 40 d → primera del panel
    expect(dash[0].name).toBe("Joven con historia");
    expect(dash[0].daysSinceLastActivity).toBe(40);
    expect(dash[0].level).toBe("red");
    expect(dash[0].sessionCount).toBe(1);
    expect(Math.round(dash[0].totalMs / 60_000)).toBe(25);
    expect(dash[0].lastSessionAt?.toISOString()).toBe(
      ts(-40 * 1440).toISOString(),
    );

    await getDb()
      .delete(sessions)
      .where(sql`${sessions.id} = ${openId}`);
  });
});
