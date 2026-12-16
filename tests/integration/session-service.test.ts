import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { inArray, sql } from "drizzle-orm";
import { closeDb, getDb } from "@/db";
import { activities, focusIntervals, sessions, users } from "@/db/schema";
import { createActivity } from "@/server/activity-service";
import {
  finishSession,
  getOpenSession,
  pauseFocusing,
  reconcileOpenSession,
  advanceTimerPhase,
  resolveInterruptedSession,
  resumeFocusing,
  startSession,
  touchLastSeen,
} from "@/server/session-service";

// Integración T5.3: reglas RN-07..13 + D-05/D-07/D-11/D-17 contra Neon real,
// con reloj inyectado en cada llamada (nada depende del wall-clock).

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const t0 = new Date("2026-12-13T10:00:00Z");
const at = (min: number) => new Date(t0.getTime() + min * 60_000);

let userId = "";
let activityId = "";
let otherUserId = "";

beforeAll(async () => {
  if (!hasDb) return;
  const [u, o] = await getDb()
    .insert(users)
    .values([
      { email: `e2e-sv-${stamp}@example.test` },
      { email: `e2e-sv-x-${stamp}@example.test` },
    ])
    .returning({ id: users.id });
  userId = u.id;
  otherUserId = o.id;
  const made = await createActivity(userId, {
    name: "SessionHost",
    categorySlug: "proyecto",
  });
  if (!made.ok) throw new Error("setup");
  activityId = made.data.id;
});

afterAll(async () => {
  if (!hasDb) return;
  await getDb()
    .delete(users)
    .where(inArray(users.id, [userId, otherUserId]));
  await closeDb();
});

const min = (ms: number) => Math.round(ms / 60_000);

describe.skipIf(!hasDb)("session-service", () => {
  it("rechaza actividad no active y ajenas (RF-26/RN-15)", async () => {
    await getDb()
      .update(activities)
      .set({ status: "paused" })
      .where(sql`${activities.id} = ${activityId}`);
    const bad = await startSession(
      userId,
      { id: randomUUID(), activityId, mode: "custom" },
      t0,
    );
    expect(!bad.ok && bad.error === "activity_not_active").toBe(true);
    await getDb()
      .update(activities)
      .set({ status: "active" })
      .where(sql`${activities.id} = ${activityId}`);

    const foreign = await startSession(
      otherUserId,
      { id: randomUUID(), activityId, mode: "custom" },
      t0,
    );
    expect(!foreign.ok && foreign.error === "not_found").toBe(true);
  });

  it("RN-11: dos start concurrentes → exactamente uno gana", async () => {
    const [a, b] = await Promise.all([
      startSession(
        userId,
        { id: randomUUID(), activityId, mode: "custom" },
        at(1),
      ),
      startSession(
        userId,
        { id: randomUUID(), activityId, mode: "custom" },
        at(1),
      ),
    ]);
    const oks = [a, b].filter((r) => r.ok).length;
    expect(oks).toBe(1);
    const loser = [a, b].find((r) => !r.ok);
    expect(loser && !loser.ok && loser.error === "session_open_exists").toBe(
      true,
    );
    // limpiar para los siguientes
    const open = await getOpenSession(userId);
    if (open)
      await getDb()
        .delete(sessions)
        .where(sql`${sessions.id} = ${open.id}`);
  });

  it("flujo pomodoro: start→pause→resume→finish suma solo la concentración", async () => {
    const id = randomUUID();
    const started = await startSession(
      userId,
      {
        id,
        activityId,
        mode: "pomodoro",
        config: { focusMin: 25, shortMin: 5, longMin: 15, cycles: 4 },
      },
      t0,
    );
    expect(started.ok).toBe(true);
    await touchLastSeen(userId, id, at(10)); // latido D-05 antes de pausar
    await pauseFocusing(userId, id, at(10)); // 10 min foco
    await resumeFocusing(userId, id, at(12)); // 2 min descanso (no cuenta)
    await touchLastSeen(userId, id, at(20)); // latido D-05 antes de cerrar
    const done = await finishSession(userId, id, "avancé pgvector", at(20)); // 8 más
    expect(done.ok && done.saved).toBe(true);
    if (!done.ok || !done.saved) throw new Error("finish");
    expect(min(done.data.totalMs)).toBe(18);
    expect(done.data.status).toBe("completed");
    expect(done.data.comment).toBe("avancé pgvector");
    expect(done.data.pomodoroConfig?.focusMin).toBe(25);
  });

  it("D-07/RN-10: finish con 0 efectivo NO deja registro", async () => {
    const id = randomUUID();
    await startSession(userId, { id, activityId, mode: "custom" }, t0);
    const done = await finishSession(userId, id, "nada", t0); // mismo instante
    expect(done.ok && !done.saved && done.totalMs).toBe(0);
    const rows = await getDb()
      .select()
      .from(sessions)
      .where(sql`${sessions.id} = ${id}`);
    expect(rows).toHaveLength(0);
    const ivs = await getDb()
      .select()
      .from(focusIntervals)
      .where(sql`${focusIntervals.sessionId} = ${id}`);
    expect(ivs).toHaveLength(0); // borrado en cascada, sin huérfanos
  });

  it("reconcile: recarga breve → CONTINUA con el foco intacto (D-05)", async () => {
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
    const id = randomUUID();
    await startSession(userId, { id, activityId, mode: "custom" }, at(0));
    const r = await reconcileOpenSession(userId, at(2)); // volvió a los 2 min
    expect(r.ok && r.reconciled).toBe(false);
    expect(r.ok && r.data?.status).toBe("running");
    const open = await getDb()
      .select()
      .from(focusIntervals)
      .where(
        sql`${focusIntervals.sessionId} = ${id} AND ${focusIntervals.endedAt} IS NULL`,
      );
    expect(open).toHaveLength(1); // NO se cerró: la recarga no parte la fase
  });

  it("reconcile: brecha larga → interrupted con crédito ≤ tolerancia", async () => {
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
    const id = randomUUID();
    await startSession(userId, { id, activityId, mode: "custom" }, at(-120));
    const r = await reconcileOpenSession(userId, at(0));
    expect(r.ok && "data" in r && r.data?.status).toBe("interrupted");
    if (r.ok && r.data) expect(min(r.data.totalMs)).toBe(5); // solo la tolerancia
    const open = await getOpenSession(userId);
    expect(open?.status).toBe("interrupted"); // sigue bloqueando (RN-11)
  });

  it("resolve interrupted: save con minutos confirmados | discard borra", async () => {
    const pending = await getOpenSession(userId);
    if (!pending) throw new Error("setup: falta interrupted");
    const saved = await resolveInterruptedSession(
      userId,
      {
        sessionId: pending.id,
        choice: "save",
        confirmedMinutes: 12,
        comment: "corte",
      },
      at(5),
    );
    expect(saved.ok && saved.data && min(saved.data.totalMs)).toBe(12);
    expect(saved.ok && saved.data?.status).toBe("completed");

    // segunda corrida para probar discard
    const id2 = randomUUID();
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
    await startSession(
      userId,
      { id: id2, activityId, mode: "custom" },
      at(-60),
    );
    await reconcileOpenSession(userId, at(0));
    const discarded = await resolveInterruptedSession(
      userId,
      { sessionId: id2, choice: "discard" },
      at(1),
    );
    expect(discarded.ok && discarded.data).toBeNull();
    expect(
      await getDb()
        .select()
        .from(sessions)
        .where(sql`${sessions.id} = ${id2}`),
    ).toHaveLength(0);
    expect(await getOpenSession(userId)).toBeNull();
  });

  it("resolve interrupted: confirmar menos que intervalos previos recorta sin negativos", async () => {
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
    const id = randomUUID();
    await startSession(userId, { id, activityId, mode: "custom" }, at(-120));
    await touchLastSeen(userId, id, at(-110));
    await pauseFocusing(userId, id, at(-110)); // 10 min foco
    await resumeFocusing(userId, id, at(-100)); // abre segundo foco
    const rec = await reconcileOpenSession(userId, at(0)); // 5 min crédito
    expect(rec.ok && rec.data?.status).toBe("interrupted");
    expect(rec.ok && rec.data && min(rec.data.totalMs)).toBe(15);

    const saved = await resolveInterruptedSession(
      userId,
      { sessionId: id, choice: "save", confirmedMinutes: 5, comment: "real" },
      at(1),
    );
    expect(saved.ok && saved.data?.status).toBe("completed");
    if (!saved.ok || !saved.data) throw new Error("resolve save");
    expect(min(saved.data.totalMs)).toBe(5);
    const ivs = await getDb()
      .select()
      .from(focusIntervals)
      .where(sql`${focusIntervals.sessionId} = ${id}`);
    expect(ivs).toHaveLength(1);
    const duration = ivs[0]!.endedAt!.getTime() - ivs[0]!.startedAt.getTime();
    expect(min(duration)).toBe(5);
    expect(ivs[0]!.endedAt!.getTime()).toBeGreaterThanOrEqual(
      ivs[0]!.startedAt.getTime(),
    );
  });

  it("resolve interrupted: confirmar 0 borra la sesión (D-07/RN-10)", async () => {
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
    const id = randomUUID();
    await startSession(userId, { id, activityId, mode: "custom" }, at(-120));
    await touchLastSeen(userId, id, at(-110));
    await pauseFocusing(userId, id, at(-110));
    await resumeFocusing(userId, id, at(-100));
    await reconcileOpenSession(userId, at(0));
    const saved = await resolveInterruptedSession(
      userId,
      { sessionId: id, choice: "save", confirmedMinutes: 0 },
      at(1),
    );
    expect(saved.ok && saved.data).toBeNull();
    expect(
      await getDb()
        .select()
        .from(sessions)
        .where(sql`${sessions.id} = ${id}`),
    ).toHaveLength(0);
  });

  it("resolve interrupted: minutos mayores al tiempo transcurrido se rechazan", async () => {
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
    const id = randomUUID();
    await startSession(userId, { id, activityId, mode: "custom" }, at(-30));
    await reconcileOpenSession(userId, at(0));
    const bad = await resolveInterruptedSession(
      userId,
      { sessionId: id, choice: "save", confirmedMinutes: 31 },
      at(0),
    );
    expect(!bad.ok && bad.error === "invalid_input").toBe(true);
    expect((await getOpenSession(userId))?.status).toBe("interrupted");
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
  });

  it("D-11: reintentos de start/finish con el mismo uuid son idempotentes", async () => {
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
    const id = randomUUID();
    const s1 = await startSession(
      userId,
      { id, activityId, mode: "custom" },
      at(0),
    );
    const s2 = await startSession(
      userId,
      { id, activityId, mode: "custom" },
      at(0),
    );
    expect(s1.ok && s2.ok && s2.data.id === id).toBe(true);
    expect(
      await getDb()
        .select()
        .from(sessions)
        .where(sql`${sessions.userId} = ${userId}`),
    ).toHaveLength(1);

    await touchLastSeen(userId, id, at(10));
    const f1 = await finishSession(userId, id, "uno", at(10));
    const f2 = await finishSession(userId, id, "dos", at(11));
    expect(f1.ok && f1.saved && min(f1.data.totalMs)).toBe(10);
    expect(f2.ok && f2.saved && min(f2.data.totalMs)).toBe(10);
    expect(f2.ok && f2.saved && f2.data.comment).toBe("uno");
  });

  it("config de Personalizado se persiste para reconstruir sin snapshot", async () => {
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
    const id = randomUUID();
    const started = await startSession(
      userId,
      {
        id,
        activityId,
        mode: "custom",
        config: { focusMin: 90, shortMin: 5, longMin: 15, cycles: 4 },
      },
      at(0),
    );
    expect(started.ok && started.data.pomodoroConfig?.focusMin).toBe(90);
    await finishSession(userId, id, undefined, at(1));
  });

  it("timer_state persiste fase, ciclo, pausa y restante (D-05/RNF-15)", async () => {
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
    const id = randomUUID();
    const started = await startSession(
      userId,
      {
        id,
        activityId,
        mode: "pomodoro",
        config: { focusMin: 25, shortMin: 5, longMin: 15, cycles: 2 },
      },
      at(0),
    );
    expect(started.ok && started.data.timerState).toEqual({
      phase: "focus",
      cycle: 1,
      paused: false,
      deadlineAt: at(25).getTime(),
      pausedRemainingMs: 0,
    });

    await touchLastSeen(userId, id, at(25));
    const breakState = await advanceTimerPhase(userId, id, at(25));
    expect(breakState.ok && breakState.data.timerState).toEqual({
      phase: "short",
      cycle: 1,
      paused: false,
      deadlineAt: at(30).getTime(),
      pausedRemainingMs: 0,
    });

    await touchLastSeen(userId, id, at(30));
    const focus2 = await advanceTimerPhase(userId, id, at(30));
    expect(focus2.ok && focus2.data.timerState).toMatchObject({
      phase: "focus",
      cycle: 2,
      paused: false,
      deadlineAt: at(55).getTime(),
    });

    await touchLastSeen(userId, id, at(35));
    const paused = await pauseFocusing(userId, id, at(35));
    expect(paused.ok && paused.data.timerState).toEqual({
      phase: "focus",
      cycle: 2,
      paused: true,
      deadlineAt: null,
      pausedRemainingMs: 20 * 60_000,
    });

    // Reanudar mucho después de una pausa manual no es una ausencia (no interrumpe).
    const resumed = await resumeFocusing(userId, id, at(100));
    expect(resumed.ok && resumed.data.timerState).toEqual({
      phase: "focus",
      cycle: 2,
      paused: false,
      deadlineAt: at(120).getTime(),
      pausedRemainingMs: 0,
    });
    // limpiar
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
  });

  it("D-05: pausar tras ausencia larga interrumpe con crédito topado, no acredita todo", async () => {
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
    const id = randomUUID();
    await startSession(userId, { id, activityId, mode: "custom" }, at(0));
    const paused = await pauseFocusing(userId, id, at(10)); // sin latidos
    expect(!paused.ok && paused.error === "session_interrupted").toBe(true);
    const open = await getOpenSession(userId);
    expect(open?.status).toBe("interrupted");
    expect(min(open?.totalMs ?? 0)).toBe(5); // lastSeen(0) + tolerancia 5
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
  });

  it("fin de fase con tick tardío cierra en el deadline (no suma el retraso)", async () => {
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
    const id = randomUUID();
    await startSession(
      userId,
      {
        id,
        activityId,
        mode: "pomodoro",
        config: { focusMin: 25, shortMin: 5, longMin: 15, cycles: 2 },
      },
      at(0),
    );
    await touchLastSeen(userId, id, at(26)); // latido reciente
    const advanced = await advanceTimerPhase(userId, id, at(27)); // tick 2 min tarde
    expect(advanced.ok).toBe(true);
    if (advanced.ok) {
      expect(min(advanced.data.totalMs)).toBe(25);
    }
    const ivs = await getDb()
      .select({ endedAt: focusIntervals.endedAt })
      .from(focusIntervals)
      .where(sql`${focusIntervals.sessionId} = ${id}`);
    expect(ivs[0]?.endedAt?.toISOString()).toBe(at(25).toISOString());
    await getDb()
      .delete(sessions)
      .where(sql`${sessions.userId} = ${userId}`);
  });

  it("ids malformados se comportan como inexistentes (sin 500 de Postgres)", async () => {
    const paused = await pauseFocusing(userId, "no-es-uuid", at(0));
    expect(!paused.ok && paused.error === "not_found").toBe(true);
    const finished = await finishSession(
      userId,
      "no-es-uuid",
      undefined,
      at(0),
    );
    expect(!finished.ok && finished.error === "not_found").toBe(true);
  });
});
