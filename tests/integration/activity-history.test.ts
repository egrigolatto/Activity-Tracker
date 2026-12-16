import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { inArray, sql } from "drizzle-orm";
import { closeDb, getDb } from "@/db";
import { activities, sessions, users } from "@/db/schema";
import { createActivity } from "@/server/activity-service";
import { getActivityDetail } from "@/server/activity-history";
import {
  deleteSession,
  finishSession,
  pauseFocusing,
  resumeFocusing,
  startSession,
  touchLastSeen,
  updateSessionComment,
} from "@/server/session-service";

// Integración T6.1–T6.3 (RF-29..32, D-14, RN-15) contra Neon real:
// métricas derivadas en consulta, historial cronológico, edición de comentario
// y borrado con recálculo automático. Reloj fijo inyectado.

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const NOW = new Date("2026-12-15T12:00:00Z");
const dayAgo = (days: number, min = 0) =>
  new Date(NOW.getTime() - days * 86_400_000 + min * 60_000);

let userId = "";
let otherUserId = "";
let activityId = "";
let s1Id = "";
let s2Id = "";
let s3Id = "";

async function completeSession(
  id: string,
  start: Date,
  end: Date,
  comment: string | null,
  mode: "pomodoro" | "custom" = "custom",
): Promise<void> {
  const started = await startSession(userId, { id, activityId, mode }, start);
  if (!started.ok) throw new Error(`start falló: ${started.error}`);
  // Simula el latido del navegador antes del cierre (D-05).
  await touchLastSeen(userId, id, end);
  const finished = await finishSession(userId, id, comment ?? undefined, end);
  if (!finished.ok || !finished.saved) throw new Error("finish falló");
}

beforeAll(async () => {
  if (!hasDb) return;
  const [u, o] = await getDb()
    .insert(users)
    .values([
      { email: `e2e-hist-${stamp}@example.test` },
      { email: `e2e-hist-x-${stamp}@example.test` },
    ])
    .returning({ id: users.id });
  userId = u.id;
  otherUserId = o.id;
  const made = await createActivity(userId, {
    name: "Con historial",
    categorySlug: "curso",
  });
  if (!made.ok) throw new Error("setup actividad");
  activityId = made.data.id;
  // base RN-D2 determinista para el estado "sin sesiones"
  await getDb()
    .update(activities)
    .set({ createdAt: dayAgo(30) })
    .where(sql`${activities.id} = ${activityId}`);

  // s1: hace 10 días, 25 min en un tramo
  s1Id = randomUUID();
  await completeSession(s1Id, dayAgo(10, -25), dayAgo(10), "primera");
  // s2: hace 5 días, 2 tramos de 15 min separados por pausa (30 min total)
  s2Id = randomUUID();
  const start2 = dayAgo(5, -40);
  const started = await startSession(
    userId,
    { id: s2Id, activityId, mode: "pomodoro" },
    start2,
  );
  if (!started.ok) throw new Error("start s2");
  await touchLastSeen(userId, s2Id, dayAgo(5, -25));
  if (!(await pauseFocusing(userId, s2Id, dayAgo(5, -25))).ok) {
    throw new Error("pause s2");
  }
  if (!(await resumeFocusing(userId, s2Id, dayAgo(5, -15))).ok) {
    throw new Error("resume s2");
  }
  await touchLastSeen(userId, s2Id, dayAgo(5));
  const fin2 = await finishSession(userId, s2Id, "con pausa", dayAgo(5));
  if (!fin2.ok || !fin2.saved) throw new Error("finish s2");
  // s3: hace 2 días, 45 min sin comentario
  s3Id = randomUUID();
  await completeSession(s3Id, dayAgo(2, -45), dayAgo(2), null);
});

afterAll(async () => {
  if (!hasDb) return;
  await getDb()
    .delete(users)
    .where(inArray(users.id, [userId, otherUserId]));
  await closeDb();
});

describe.skipIf(!hasDb)("activity-history (T6.1–T6.3)", () => {
  it("métricas derivadas y orden cronológico inverso (RF-29/30)", async () => {
    const detail = await getActivityDetail(userId, activityId, NOW);
    expect(detail).not.toBeNull();
    if (!detail) return;

    expect(detail.metrics.sessionCount).toBe(3);
    expect(Math.round(detail.metrics.totalMs / 60_000)).toBe(100); // 25+30+45
    expect(detail.metrics.lastSessionAt?.toISOString()).toBe(
      dayAgo(2).toISOString(),
    );
    expect(detail.metrics.daysSinceLastActivity).toBe(2);
    expect(detail.metrics.level).toBe("green");

    expect(detail.history.map((h) => h.id)).toEqual([s3Id, s2Id, s1Id]);
    const s2 = detail.history.find((h) => h.id === s2Id)!;
    expect(s2.intervalCount).toBe(2);
    expect(Math.round(s2.totalMs / 60_000)).toBe(30); // la pausa NO computa
    expect(s2.comment).toBe("con pausa");
    expect(detail.history.find((h) => h.id === s3Id)?.comment).toBeNull();
  });

  it("solo sesiones completed entran al historial (RF-29)", async () => {
    const openId = randomUUID();
    const st = await startSession(
      userId,
      { id: openId, activityId, mode: "custom" },
      dayAgo(1),
    );
    if (!st.ok) throw new Error("start abierta");
    const detail = await getActivityDetail(userId, activityId, NOW);
    expect(detail?.metrics.sessionCount).toBe(3);
    expect(detail?.history.some((h) => h.id === openId)).toBe(false);
    // limpiar la abierta para no bloquear el resto (RN-11)
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.id} = ${openId}`);
  });

  it("RN-15/RF-05: actividad ajena es invisible (null) y no se muta", async () => {
    expect(await getActivityDetail(otherUserId, activityId, NOW)).toBeNull();

    const upd = await updateSessionComment(otherUserId, s1Id, "hack");
    expect(!upd.ok && upd.error === "not_found").toBe(true);
    const del = await deleteSession(otherUserId, s1Id);
    expect(!del.ok && del.error === "not_found").toBe(true);

    const detail = await getActivityDetail(userId, activityId, NOW);
    expect(detail?.history.find((h) => h.id === s1Id)?.comment).toBe("primera");
  });

  it("editar comentario (RF-31): trim, vaciar → null, validación y estado", async () => {
    const upd = await updateSessionComment(userId, s1Id, "  actualizado  ");
    expect(upd.ok).toBe(true);
    let detail = await getActivityDetail(userId, activityId, NOW);
    expect(detail?.history.find((h) => h.id === s1Id)?.comment).toBe(
      "actualizado",
    );

    const cleared = await updateSessionComment(userId, s1Id, "   ");
    expect(cleared.ok).toBe(true);
    detail = await getActivityDetail(userId, activityId, NOW);
    expect(detail?.history.find((h) => h.id === s1Id)?.comment).toBeNull();

    const tooLong = await updateSessionComment(userId, s1Id, "x".repeat(2001));
    expect(!tooLong.ok && tooLong.error === "invalid_input").toBe(true);

    // no se puede editar una sesión en curso
    const openId = randomUUID();
    const st = await startSession(
      userId,
      { id: openId, activityId, mode: "custom" },
      dayAgo(1),
    );
    if (!st.ok) throw new Error("start abierta");
    const bad = await updateSessionComment(userId, openId, "no va");
    expect(!bad.ok && bad.error === "invalid_state").toBe(true);
    const badDel = await deleteSession(userId, openId);
    expect(!badDel.ok && badDel.error === "invalid_state").toBe(true);
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.id} = ${openId}`);
  });

  it("borrar sesión recalcula derivados automáticamente (RF-32, D-14)", async () => {
    expect((await deleteSession(userId, s3Id)).ok).toBe(true);
    let detail = await getActivityDetail(userId, activityId, NOW);
    expect(detail?.metrics.sessionCount).toBe(2);
    expect(Math.round((detail?.metrics.totalMs ?? 0) / 60_000)).toBe(55);
    expect(detail?.metrics.lastSessionAt?.toISOString()).toBe(
      dayAgo(5).toISOString(),
    );
    expect(detail?.metrics.daysSinceLastActivity).toBe(5);

    expect((await deleteSession(userId, s2Id)).ok).toBe(true);
    detail = await getActivityDetail(userId, activityId, NOW);
    expect(detail?.metrics.sessionCount).toBe(1);
    expect(Math.round((detail?.metrics.totalMs ?? 0) / 60_000)).toBe(25);
    expect(detail?.metrics.lastSessionAt?.toISOString()).toBe(
      dayAgo(10).toISOString(),
    );

    expect((await deleteSession(userId, s1Id)).ok).toBe(true);
    detail = await getActivityDetail(userId, activityId, NOW);
    expect(detail?.metrics).toEqual({
      sessionCount: 0,
      totalMs: 0,
      lastSessionAt: null,
      daysSinceLastActivity: 30, // RN-D2: sin sesiones vuelve a la fecha de creación
      level: "none", // RF-17/D-13: gris sin sesiones
    });
    expect(detail?.history).toEqual([]);

    // borrar dos veces → not_found (sin efectos)
    const again = await deleteSession(userId, s1Id);
    expect(!again.ok && again.error === "not_found").toBe(true);
  });

  it("conteo real de sesiones para borrar actividad (RF-10)", async () => {
    const made = await createActivity(userId, {
      name: "Se va con todo",
      categorySlug: "otro",
    });
    if (!made.ok) throw new Error("setup");
    const id = made.data.id;
    const sid = randomUUID();
    if (
      !(
        await startSession(
          userId,
          { id: sid, activityId: id, mode: "custom" },
          dayAgo(1, -10),
        )
      ).ok
    ) {
      throw new Error("start");
    }
    await touchLastSeen(userId, sid, dayAgo(1));
    const fin = await finishSession(userId, sid, undefined, dayAgo(1));
    if (!fin.ok || !fin.saved) throw new Error("finish");
    const { getActivityDeletionInfo } =
      await import("@/server/activity-service");
    const info = await getActivityDeletionInfo(userId, id);
    expect(info?.sessionCount).toBe(1);
    await getDb()
      .delete(activities)
      .where(sql`${activities.id} = ${id}`);
  });
});
