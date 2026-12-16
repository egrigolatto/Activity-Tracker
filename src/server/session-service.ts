import "server-only";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { activities, focusIntervals, sessions } from "@/db/schema";
import {
  adjustIntervalsToTotal,
  DEFAULT_TOLERANCE_MS,
  effectiveMs,
  finalizeSession,
  reconcileOpenInterval,
  type IntervalView,
} from "@/lib/session-time";
import { POMODORO_DEFAULTS, type PomodoroConfig } from "@/lib/pomodoro-config";
import { nextPhase, phaseDurationMs } from "@/lib/pomodoro-machine";
import {
  parseTimerState,
  type SessionTimerState,
} from "@/lib/session-timer-state";

// Motor de sesiones (Fase 5). Reglas: RN-07..13, D-05/D-07/D-11/D-17.
// Todo el cálculo temporal delega en session-time (puro, 100 % ramas); acá se
// persisten SUS decisiones. El userId entra en cada WHERE (RNF-02/RN-15).

export { POMODORO_DEFAULTS, type PomodoroConfig };

const startSchema = z.object({
  id: z.string().uuid("id de sesión inválido."),
  activityId: z.string().uuid(),
  mode: z.enum(["pomodoro", "custom"]),
  config: z
    .object({
      focusMin: z.number().int().min(1).max(600),
      shortMin: z.number().int().min(0).max(120),
      longMin: z.number().int().min(0).max(240),
      cycles: z.number().int().min(1).max(20),
    })
    .optional(),
});

const resolveSchema = z.object({
  sessionId: z.string().uuid(),
  choice: z.enum(["save", "discard"]),
  confirmedMinutes: z.number().int().min(0).max(1440).optional(),
  comment: z.string().trim().max(2000).optional(),
});

export type SessionView = {
  id: string;
  activityId: string;
  mode: "pomodoro" | "custom";
  status: "running" | "interrupted" | "completed";
  startedAt: Date;
  endedAt: Date | null;
  comment: string | null;
  pomodoroConfig: PomodoroConfig | null;
  timerState: SessionTimerState | null;
  intervals: IntervalView[];
  /** ms efectivos hasta ahora (ahora = lastKnownNow de los datos) */
  totalMs: number;
};

export type SessionError = {
  ok: false;
  error:
    | "invalid_input"
    | "not_found"
    | "activity_not_active"
    | "session_open_exists"
    | "session_interrupted"
    | "invalid_state";
  message?: string;
};

export type SessionResult<T> = { ok: true; data: T } | SessionError;

function isUniqueViolation(e: unknown): boolean {
  let cur: unknown = e;
  while (cur instanceof Error) {
    if ((cur as { code?: string }).code === "23505") return true;
    cur = (cur as { cause?: unknown }).cause;
  }
  return false;
}

async function loadView(
  row: typeof sessions.$inferSelect,
): Promise<SessionView> {
  const ivs = await getDb()
    .select({
      startedAt: focusIntervals.startedAt,
      endedAt: focusIntervals.endedAt,
    })
    .from(focusIntervals)
    .where(eq(focusIntervals.sessionId, row.id))
    .orderBy(asc(focusIntervals.startedAt));
  const lastEnd = ivs.reduce(
    (acc, i) => (i.endedAt && i.endedAt > acc ? i.endedAt : acc),
    row.startedAt,
  );
  return {
    id: row.id,
    activityId: row.activityId,
    mode: row.mode,
    status: row.status,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    comment: row.comment,
    pomodoroConfig: (row.pomodoroConfig as PomodoroConfig | null) ?? null,
    timerState: parseTimerState(row.timerState),
    intervals: ivs,
    // para sesiones cerradas el total es exacto; para abiertas, hasta el
    // último timestamp conocido (la UI proyecta el "ahora" local aparte).
    totalMs: effectiveMs(ivs, lastEnd),
  };
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function findOwned(userId: string, sessionId: string) {
  if (!UUID_RE.test(sessionId)) return null;
  const [row] = await getDb()
    .select()
    .from(sessions)
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)))
    .limit(1);
  return row ?? null;
}

type SessionRow = typeof sessions.$inferSelect;

function configOf(row: SessionRow): PomodoroConfig {
  return (row.pomodoroConfig as PomodoroConfig | null) ?? POMODORO_DEFAULTS;
}

const interruptedError = (): SessionError => ({
  ok: false,
  error: "session_interrupted",
  message:
    "La sesión se interrumpió por una ausencia larga. Confirmá el tiempo real.",
});

/**
 * Estado operativo de la fila: usa el persistido o reconstruye uno razonable
 * para sesiones creadas antes de la columna timer_state.
 */
function resolveTimerState(
  row: SessionRow,
  intervals: IntervalRow[],
): SessionTimerState {
  const stored = parseTimerState(row.timerState);
  if (stored) return stored;
  const config = configOf(row);
  const open = intervals.find((i) => i.endedAt === null) ?? null;
  const cycle = Math.max(
    1,
    intervals.filter((i) => i.endedAt !== null).length + (open ? 1 : 0),
  );
  if (open) {
    return {
      phase: "focus",
      cycle,
      paused: false,
      deadlineAt: open.startedAt.getTime() + phaseDurationMs("focus", config),
      pausedRemainingMs: 0,
    };
  }
  return {
    phase: "focus",
    cycle,
    paused: true,
    deadlineAt: null,
    pausedRemainingMs: phaseDurationMs("focus", config),
  };
}

/**
 * Guard D-05 para acciones directas (pausar/reanudar/avanzar/finalizar): si
 * la sesión running no pausada lleva >tolerancia sin señal de vida, la marca
 * interrupted con el crédito topado en lugar de acreditar el wall-clock.
 */
async function interruptIfStale(
  row: SessionRow,
  state: SessionTimerState,
  intervals: IntervalRow[],
  now: Date,
  toleranceMs: number = DEFAULT_TOLERANCE_MS,
): Promise<boolean> {
  if (state.paused) return false;
  const open = intervals.find((i) => i.endedAt === null) ?? null;
  const lastAliveMs = Math.max(
    open?.startedAt.getTime() ?? 0,
    row.lastSeenAt.getTime(),
  );
  if (now.getTime() - lastAliveMs <= toleranceMs) return false;
  const closedAt = open ? new Date(lastAliveMs + toleranceMs) : null;
  await getDb().transaction(async (tx) => {
    if (open && closedAt) {
      await tx
        .update(focusIntervals)
        .set({ endedAt: closedAt })
        .where(
          and(eq(focusIntervals.id, open.id), isNull(focusIntervals.endedAt)),
        );
    }
    await tx
      .update(sessions)
      .set({ status: "interrupted", lastSeenAt: now })
      .where(and(eq(sessions.id, row.id), eq(sessions.userId, row.userId)));
  });
  return true;
}

/** Inicia corrida: actividad propia y `active` (RF-26/D-10), sin otra abierta (RN-11). */
export async function startSession(
  userId: string,
  input: unknown,
  now: Date = new Date(),
): Promise<SessionResult<SessionView>> {
  const parsed = startSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "invalid_input",
      message: "Datos de sesión inválidos.",
    };
  }
  const [activity] = await getDb()
    .select({ id: activities.id, status: activities.status })
    .from(activities)
    .where(
      and(
        eq(activities.id, parsed.data.activityId),
        eq(activities.userId, userId),
      ),
    )
    .limit(1);
  if (!activity) return { ok: false, error: "not_found" };
  if (activity.status !== "active") {
    return {
      ok: false,
      error: "activity_not_active",
      message: "La actividad debe estar activa para registrar sesiones.",
    };
  }
  const chosenConfig = parsed.data.config ?? POMODORO_DEFAULTS;
  const initialTimerState: SessionTimerState = {
    phase: "focus",
    cycle: 1,
    paused: false,
    deadlineAt: now.getTime() + phaseDurationMs("focus", chosenConfig),
    pausedRemainingMs: 0,
  };
  try {
    const [row] = await getDb().transaction(async (tx) => {
      const [created] = await tx
        .insert(sessions)
        .values({
          id: parsed.data.id,
          userId,
          activityId: parsed.data.activityId,
          mode: parsed.data.mode,
          status: "running",
          startedAt: now,
          lastSeenAt: now,
          // Snapshot de duraciones para ambos modos: Personalizado usa
          // focusMin como duración objetivo y debe sobrevivir a la pérdida
          // del snapshot local (D-05/RNF-15).
          pomodoroConfig: chosenConfig,
          timerState: initialTimerState,
        })
        .returning();
      await tx
        .insert(focusIntervals)
        .values({ sessionId: created.id, startedAt: now });
      return [created];
    });
    return { ok: true, data: await loadView(row) };
  } catch (e) {
    if (isUniqueViolation(e)) {
      // D-11: reintento del mismo uuid de cliente → devolver la sesión ya
      // creada en vez de reportar una sesión abierta falsa.
      const existing = await findOwned(userId, parsed.data.id);
      if (
        existing?.status === "running" &&
        existing.activityId === parsed.data.activityId &&
        existing.mode === parsed.data.mode
      ) {
        return { ok: true, data: await loadView(existing) };
      }
      // RN-11: carrera ganada por otra transacción o sesión ya abierta
      return {
        ok: false,
        error: "session_open_exists",
        message: "Ya tenés una sesión abierta.",
      };
    }
    throw e;
  }
}

/** Pausa manual (o idempotente): cierra el foco abierto y congela el restante. */
export async function pauseFocusing(
  userId: string,
  sessionId: string,
  now: Date = new Date(),
): Promise<SessionResult<SessionView>> {
  const row = await findOwned(userId, sessionId);
  if (!row) return { ok: false, error: "not_found" };
  if (row.status !== "running") return { ok: false, error: "invalid_state" };
  const intervals = await getIntervals(sessionId);
  const state = resolveTimerState(row, intervals);
  if (await interruptIfStale(row, state, intervals, now)) {
    return interruptedError();
  }
  const remaining = state.paused
    ? state.pausedRemainingMs
    : state.deadlineAt !== null
      ? Math.max(0, state.deadlineAt - now.getTime())
      : state.pausedRemainingMs;
  const nextState: SessionTimerState = state.paused
    ? state
    : {
        ...state,
        paused: true,
        deadlineAt: null,
        pausedRemainingMs: remaining,
      };
  await getDb().transaction(async (tx) => {
    await tx
      .update(focusIntervals)
      .set({ endedAt: now })
      .where(
        and(
          eq(focusIntervals.sessionId, sessionId),
          isNull(focusIntervals.endedAt),
        ),
      );
    await tx
      .update(sessions)
      .set({ timerState: nextState, lastSeenAt: now })
      .where(
        and(
          eq(sessions.id, sessionId),
          eq(sessions.userId, userId),
          eq(sessions.status, "running"),
        ),
      );
  });
  const fresh = await findOwned(userId, sessionId);
  return { ok: true, data: await loadView(fresh!) };
}

/** Reanuda una fase pausada (focus o descanso); no transiciona de fase. */
export async function resumeFocusing(
  userId: string,
  sessionId: string,
  now: Date = new Date(),
): Promise<SessionResult<SessionView>> {
  const row = await findOwned(userId, sessionId);
  if (!row) return { ok: false, error: "not_found" };
  if (row.status !== "running") return { ok: false, error: "invalid_state" };
  const intervals = await getIntervals(sessionId);
  const state = resolveTimerState(row, intervals);
  if (!state.paused) {
    if (await interruptIfStale(row, state, intervals, now)) {
      return interruptedError();
    }
    // Idempotencia: si ya estaba corriendo, solo renueva la señal de vida.
    if (state.phase === "focus" && !intervals.some((i) => i.endedAt === null)) {
      await getDb()
        .insert(focusIntervals)
        .values({ sessionId, startedAt: now })
        .onConflictDoNothing();
    }
    await touchLastSeen(userId, sessionId, now);
    const fresh = await findOwned(userId, sessionId);
    return { ok: true, data: await loadView(fresh!) };
  }
  const nextState: SessionTimerState = {
    ...state,
    paused: false,
    deadlineAt: now.getTime() + state.pausedRemainingMs,
    pausedRemainingMs: 0,
  };
  await getDb().transaction(async (tx) => {
    if (state.phase === "focus" && !intervals.some((i) => i.endedAt === null)) {
      await tx
        .insert(focusIntervals)
        .values({ sessionId, startedAt: now })
        .onConflictDoNothing();
    }
    await tx
      .update(sessions)
      .set({ timerState: nextState, lastSeenAt: now })
      .where(
        and(
          eq(sessions.id, sessionId),
          eq(sessions.userId, userId),
          eq(sessions.status, "running"),
        ),
      );
  });
  const fresh = await findOwned(userId, sessionId);
  return { ok: true, data: await loadView(fresh!) };
}

/**
 * Transición automática de fase Pomodoro (fin de concentración o de descanso).
 * El servidor calcula la próxima fase con la máquina pura y persiste el nuevo
 * timerState. Al cerrar un foco vencido usa el deadline (si el tick llegó
 * tarde dentro de la tolerancia), no el wall-clock completo.
 */
export async function advanceTimerPhase(
  userId: string,
  sessionId: string,
  now: Date = new Date(),
): Promise<SessionResult<SessionView>> {
  const row = await findOwned(userId, sessionId);
  if (!row) return { ok: false, error: "not_found" };
  if (row.status !== "running") return { ok: false, error: "invalid_state" };
  if (row.mode !== "pomodoro") return { ok: false, error: "invalid_state" };
  const intervals = await getIntervals(sessionId);
  const state = resolveTimerState(row, intervals);
  if (state.paused) return { ok: false, error: "invalid_state" };
  if (await interruptIfStale(row, state, intervals, now)) {
    return interruptedError();
  }
  const config = configOf(row);
  const next = nextPhase({ phase: state.phase, cycle: state.cycle }, config);
  const nextState: SessionTimerState = {
    phase: next.phase,
    cycle: next.cycle,
    paused: false,
    deadlineAt: now.getTime() + phaseDurationMs(next.phase, config),
    pausedRemainingMs: 0,
  };
  const open = intervals.find((i) => i.endedAt === null) ?? null;
  await getDb().transaction(async (tx) => {
    if (state.phase === "focus") {
      if (open) {
        const deadline = state.deadlineAt ?? now.getTime();
        const closeAtMs = Math.min(
          now.getTime(),
          Math.max(open.startedAt.getTime(), deadline),
        );
        await tx
          .update(focusIntervals)
          .set({ endedAt: new Date(closeAtMs) })
          .where(
            and(eq(focusIntervals.id, open.id), isNull(focusIntervals.endedAt)),
          );
      }
    } else if (!open) {
      await tx
        .insert(focusIntervals)
        .values({ sessionId, startedAt: now })
        .onConflictDoNothing();
    }
    await tx
      .update(sessions)
      .set({ timerState: nextState, lastSeenAt: now })
      .where(
        and(
          eq(sessions.id, sessionId),
          eq(sessions.userId, userId),
          eq(sessions.status, "running"),
        ),
      );
  });
  const fresh = await findOwned(userId, sessionId);
  return { ok: true, data: await loadView(fresh!) };
}

/** Sesión abierta del usuario (running o interrupted), para banner/timer. */
export async function getOpenSession(
  userId: string,
): Promise<SessionView | null> {
  const [row] = await getDb()
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.userId, userId),
        inArray(sessions.status, ["running", "interrupted"]),
      ),
    )
    .orderBy(desc(sessions.startedAt))
    .limit(1);
  return row ? loadView(row) : null;
}

/**
 * Al montar la app (RNF-15): aplica la política de D-05 a la sesión running
 * con intervalo abierto (breve → cierra y sigue; larga → interrupted).
 */
export async function reconcileOpenSession(
  userId: string,
  now: Date = new Date(),
  toleranceMs: number = DEFAULT_TOLERANCE_MS,
): Promise<
  { ok: true; data: SessionView | null; reconciled: boolean } | SessionError
> {
  const open = await getOpenSession(userId);
  if (!open) return { ok: true, data: null, reconciled: false };
  if (open.status !== "running")
    return { ok: true, data: open, reconciled: false };
  const openInterval = open.intervals.find((i) => i.endedAt === null);

  // señal de vida = max(inicio del intervalo abierto, último keepalive)
  const [meta] = await getDb()
    .select({ ls: sessions.lastSeenAt })
    .from(sessions)
    .where(eq(sessions.id, open.id))
    .limit(1);
  const lastSeen = meta?.ls ?? open.startedAt;

  if (!openInterval) {
    // Sesiones legacy sin timerState: comportamiento previo.
    if (!open.timerState) {
      return { ok: true, data: open, reconciled: false };
    }
    // Pausa manual: no se interrumpe por ausencia; el usuario decide retomar.
    if (open.timerState.paused) {
      return { ok: true, data: open, reconciled: false };
    }
    // Descanso en curso sin intervalo abierto: se interrumpe solo si hubo
    // ausencia larga sin señal de vida.
    const lastAlive = new Date(
      Math.max(open.startedAt.getTime(), lastSeen.getTime()),
    );
    const outcome = reconcileOpenInterval(lastAlive, now, toleranceMs);
    if (outcome.kind === "continue") {
      await touchLastSeen(userId, open.id, now);
      return { ok: true, data: open, reconciled: false };
    }
    await getDb()
      .update(sessions)
      .set({ status: "interrupted", lastSeenAt: now })
      .where(eq(sessions.id, open.id));
    const row = await findOwned(userId, open.id);
    return { ok: true, data: await loadView(row!), reconciled: true };
  }

  const lastAlive = new Date(
    Math.max(openInterval.startedAt.getTime(), lastSeen.getTime()),
  );
  const outcome = reconcileOpenInterval(lastAlive, now, toleranceMs);
  if (outcome.kind === "continue") {
    // una recarga no parte el foco: sigue corriendo, solo renovamos la señal
    await touchLastSeen(userId, open.id, now);
    return { ok: true, data: open, reconciled: false };
  }
  await getDb()
    .update(focusIntervals)
    .set({ endedAt: outcome.closedAt })
    .where(
      and(
        eq(focusIntervals.sessionId, open.id),
        isNull(focusIntervals.endedAt),
      ),
    );
  await getDb()
    .update(sessions)
    .set({ status: "interrupted", lastSeenAt: now })
    .where(eq(sessions.id, open.id));
  const row = await findOwned(userId, open.id);
  return { ok: true, data: await loadView(row!), reconciled: true };
}

/** Keepalive del navegador mientras hay corrida running (~45 s). */
export async function touchLastSeen(
  userId: string,
  sessionId: string,
  now: Date = new Date(),
): Promise<void> {
  if (!UUID_RE.test(sessionId)) return;
  await getDb()
    .update(sessions)
    .set({ lastSeenAt: now })
    .where(
      and(
        eq(sessions.id, sessionId),
        eq(sessions.userId, userId),
        eq(sessions.status, "running"),
      ),
    );
}

/**
 * Cierra la corrida. Con 0 tiempo efectivo la sesión NO se persiste (D-07):
 * se elimina y se informa. Si hay tiempo: completed + comentario opcional.
 */
export async function finishSession(
  userId: string,
  sessionId: string,
  comment: string | undefined,
  now: Date = new Date(),
): Promise<
  | { ok: true; saved: true; data: SessionView }
  | { ok: true; saved: false; totalMs: 0 }
  | SessionError
> {
  const row = await findOwned(userId, sessionId);
  if (!row) return { ok: false, error: "not_found" };
  if (row.status === "completed") {
    // D-11: reintento del mismo guardado tras perder la respuesta → éxito
    return { ok: true, saved: true, data: await loadView(row) };
  }
  if (row.status !== "running") return { ok: false, error: "invalid_state" };

  const intervals = await getIntervals(sessionId);
  const state = resolveTimerState(row, intervals);
  if (await interruptIfStale(row, state, intervals, now)) {
    return interruptedError();
  }
  const result = finalizeSession(intervals, now);
  if (!result.saveable || result.totalMs === 0) {
    // D-07: sin concentración efectiva no hay registro (ni huérfano ni 0s)
    await getDb().delete(sessions).where(eq(sessions.id, sessionId));
    return { ok: true, saved: false, totalMs: 0 };
  }
  await getDb().transaction(async (tx) => {
    if (result.closeOpenAt) {
      await tx
        .update(focusIntervals)
        .set({ endedAt: result.closeOpenAt })
        .where(
          and(
            eq(focusIntervals.sessionId, sessionId),
            isNull(focusIntervals.endedAt),
          ),
        );
    }
    await tx
      .update(sessions)
      .set({
        status: "completed",
        endedAt: now,
        comment: comment?.trim() ? comment.trim().slice(0, 2000) : null,
      })
      .where(eq(sessions.id, sessionId));
  });
  const fresh = await findOwned(userId, sessionId);
  return { ok: true, saved: true, data: await loadView(fresh!) };
}

type IntervalRow = IntervalView & { id: string };

async function getIntervals(sessionId: string): Promise<IntervalRow[]> {
  return getDb()
    .select({
      id: focusIntervals.id,
      startedAt: focusIntervals.startedAt,
      endedAt: focusIntervals.endedAt,
    })
    .from(focusIntervals)
    .where(eq(focusIntervals.sessionId, sessionId))
    .orderBy(asc(focusIntervals.startedAt));
}

/**
 * Resolución de una sesión interrupted (D-05/D-17): "save" completa con el
 * total confirmado por el usuario (extend/recorta el último intervalo; por
 * defecto el crédito ya computado), "discard" elimina TODO el registro.
 */
export async function resolveInterruptedSession(
  userId: string,
  input: unknown,
  now: Date = new Date(),
): Promise<SessionResult<SessionView | null>> {
  const parsed = resolveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const row = await findOwned(userId, parsed.data.sessionId);
  if (!row) return { ok: false, error: "not_found" };
  if (row.status !== "interrupted")
    return { ok: false, error: "invalid_state" };

  if (parsed.data.choice === "discard") {
    await getDb().delete(sessions).where(eq(sessions.id, row.id));
    return { ok: true, data: null };
  }

  const intervals = await getIntervals(row.id);
  let finalIntervals: IntervalView[] = intervals;
  if (parsed.data.confirmedMinutes !== undefined) {
    const desiredMs = parsed.data.confirmedMinutes * 60_000;
    if (desiredMs === 0) {
      await getDb().delete(sessions).where(eq(sessions.id, row.id));
      return { ok: true, data: null }; // confirmó 0 → equivale a descartar
    }
    const earliestStart = intervals.reduce(
      (min, interval) => Math.min(min, interval.startedAt.getTime()),
      row.startedAt.getTime(),
    );
    const elapsedMs = now.getTime() - earliestStart;
    if (desiredMs > elapsedMs) {
      return {
        ok: false,
        error: "invalid_input",
        message:
          "Los minutos confirmados no pueden superar el tiempo transcurrido desde el inicio de la sesión.",
      };
    }
    finalIntervals = adjustIntervalsToTotal(intervals, desiredMs);
    const last = finalIntervals[finalIntervals.length - 1];
    if (last?.endedAt && last.endedAt.getTime() > now.getTime()) {
      return {
        ok: false,
        error: "invalid_input",
        message:
          "Los minutos confirmados no pueden superar el tiempo transcurrido desde el inicio de la sesión.",
      };
    }
  }
  // D-07: sin tiempo efectivo no se guarda registro (cubre intervals vacíos y
  // confirmaciones en 0 aunque haya intervalos previos).
  if (effectiveMs(finalIntervals, now) <= 0) {
    await getDb().delete(sessions).where(eq(sessions.id, row.id));
    return { ok: true, data: null };
  }

  await getDb().transaction(async (tx) => {
    // Persistir los ajustes por PK (recorte desde el final / extensión del
    // último). Un intervalo recortado a 0 se elimina para no dejar filas
    // vacías ni duraciones negativas en las agregaciones SQL.
    for (let idx = 0; idx < finalIntervals.length; idx++) {
      const original = intervals[idx];
      const next = finalIntervals[idx];
      if (!original || !next) continue;
      const prevEnd = original.endedAt?.getTime() ?? null;
      const nextEnd = next.endedAt?.getTime() ?? null;
      if (prevEnd === nextEnd) continue;
      if (
        !next.endedAt ||
        nextEnd === null ||
        nextEnd <= original.startedAt.getTime()
      ) {
        await tx
          .delete(focusIntervals)
          .where(eq(focusIntervals.id, original.id));
      } else {
        await tx
          .update(focusIntervals)
          .set({ endedAt: next.endedAt })
          .where(eq(focusIntervals.id, original.id));
      }
    }
    await tx
      .update(sessions)
      .set({
        status: "completed",
        endedAt: now,
        comment: parsed.data.comment?.trim()
          ? parsed.data.comment.trim().slice(0, 2000)
          : null,
      })
      .where(eq(sessions.id, row.id));
  });
  const fresh = await findOwned(userId, row.id);
  return { ok: true, data: await loadView(fresh!) };
}

const updateCommentSchema = z.object({
  sessionId: z.string().uuid(),
  comment: z.string().trim().max(2000),
});

/** Edita el comentario de una sesión registrada (RF-31/D-14). Vacío → null. */
export async function updateSessionComment(
  userId: string,
  sessionId: string,
  comment: string,
): Promise<SessionResult<SessionView>> {
  const parsed = updateCommentSchema.safeParse({ sessionId, comment });
  if (!parsed.success) {
    return {
      ok: false,
      error: "invalid_input",
      message: "Comentario inválido.",
    };
  }
  const row = await findOwned(userId, parsed.data.sessionId);
  if (!row) return { ok: false, error: "not_found" };
  if (row.status !== "completed") return { ok: false, error: "invalid_state" };
  await getDb()
    .update(sessions)
    .set({ comment: parsed.data.comment || null })
    .where(
      and(eq(sessions.id, parsed.data.sessionId), eq(sessions.userId, userId)),
    );
  const fresh = await findOwned(userId, parsed.data.sessionId);
  return { ok: true, data: await loadView(fresh!) };
}

const sessionIdSchema = z.string().uuid();

/**
 * Elimina una sesión registrada (RF-32/D-14). Los derivados se recalculan
 * solos porque nunca se almacenan (D-06/RNF-12). Solo `completed`: las
 * abiertas se resuelven por el flujo del temporizador (D-05/D-17).
 */
export async function deleteSession(
  userId: string,
  sessionId: string,
): Promise<SessionResult<true>> {
  const parsed = sessionIdSchema.safeParse(sessionId);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const row = await findOwned(userId, parsed.data);
  if (!row) return { ok: false, error: "not_found" };
  if (row.status !== "completed") return { ok: false, error: "invalid_state" };
  const [removed] = await getDb()
    .delete(sessions)
    .where(and(eq(sessions.id, parsed.data), eq(sessions.userId, userId)))
    .returning({ id: sessions.id });
  if (!removed) return { ok: false, error: "not_found" };
  return { ok: true, data: true };
}
