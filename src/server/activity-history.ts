import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { focusIntervals, sessions } from "@/db/schema";
import { getActivity, type ActivityView } from "@/server/activity-service";
import { summarizeHistory, type HistoryMetrics } from "@/lib/history";

// Detalle e historial de una actividad (Fase 6, RF-29/RF-30).
// - Todo derivado se calcula en consulta (RNF-12): nunca columnas cacheadas.
// - Solo sesiones `completed` (las abiertas viven en el temporizador/banner).
// - Cada lectura filtra por el userId dueño (RN-15): actividad ajena → null
//   (la página responde 404, nunca 403 — RF-05).

export type HistorySession = {
  id: string;
  mode: "pomodoro" | "custom";
  startedAt: Date;
  endedAt: Date | null;
  /** fin del último intervalo de foco (RN-03: fecha de última actividad) */
  lastActivityAt: Date | null;
  comment: string | null;
  /** ms efectivos = Σ intervalos cerrados de la sesión */
  totalMs: number;
  /** cantidad de intervalos de concentración (RF-28) */
  intervalCount: number;
};

export type ActivityDetail = ActivityView & {
  metrics: HistoryMetrics;
  /** cronológico inverso (más reciente primero) */
  history: HistorySession[];
};

export async function getActivityDetail(
  userId: string,
  activityId: string,
  now: Date = new Date(),
): Promise<ActivityDetail | null> {
  const activity = await getActivity(userId, activityId);
  if (!activity) return null;

  const rows = await getDb()
    .select({
      id: sessions.id,
      mode: sessions.mode,
      startedAt: sessions.startedAt,
      endedAt: sessions.endedAt,
      lastActivityAt: sql<Date | null>`max(${focusIntervals.endedAt})`,
      comment: sessions.comment,
      totalMs: sql<number>`coalesce(sum(greatest(extract(epoch from (${focusIntervals.endedAt} - ${focusIntervals.startedAt})), 0) * 1000) filter (where ${focusIntervals.endedAt} is not null), 0)`,
      intervalCount: sql<number>`count(${focusIntervals.id}) filter (where ${focusIntervals.endedAt} is not null)`,
    })
    .from(sessions)
    .leftJoin(focusIntervals, eq(focusIntervals.sessionId, sessions.id))
    .where(
      and(
        eq(sessions.userId, userId),
        eq(sessions.activityId, activityId),
        eq(sessions.status, "completed"),
      ),
    )
    .groupBy(
      sessions.id,
      sessions.mode,
      sessions.startedAt,
      sessions.endedAt,
      sessions.comment,
    )
    .orderBy(desc(sessions.startedAt));

  const history: HistorySession[] = rows.map((r) => {
    const rawLast = r.lastActivityAt;
    const lastActivityAt =
      rawLast == null
        ? null
        : rawLast instanceof Date
          ? rawLast
          : new Date(rawLast);
    return {
      id: r.id,
      mode: r.mode,
      startedAt: r.startedAt,
      endedAt: r.endedAt,
      lastActivityAt,
      comment: r.comment,
      totalMs: Number(r.totalMs),
      intervalCount: Number(r.intervalCount),
    };
  });

  const metrics = summarizeHistory(history, activity.createdAt, now);
  return { ...activity, metrics, history };
}

/** Conteo real de sesiones para la confirmación de borrado (RF-10/D-08). */
export async function countUserActivitySessions(
  userId: string,
  activityId: string,
): Promise<number> {
  const [row] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(sessions)
    .where(
      and(eq(sessions.userId, userId), eq(sessions.activityId, activityId)),
    );
  return Number(row?.n ?? 0);
}
