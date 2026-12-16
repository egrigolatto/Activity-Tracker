// Derivados del historial de una actividad — puros, con reloj inyectable
// (RNF-12: nada de esto se almacena; se calcula en cada consulta).
// RF-29/RF-30: cantidad de sesiones, tiempo total, última sesión, días sin
// actividad y nivel de inactividad.

import { inactivityLevel, type InactivityLevel } from "@/lib/inactivity";

export type HistorySessionLike = {
  startedAt: Date;
  endedAt: Date | null;
  /** fin del último intervalo de foco; si falta, cae a endedAt/startedAt */
  lastActivityAt?: Date | null;
  totalMs: number;
};

export type HistoryMetrics = {
  sessionCount: number;
  totalMs: number;
  lastSessionAt: Date | null;
  daysSinceLastActivity: number;
  level: InactivityLevel;
};

/**
 * Resumen derivado del historial de sesiones completadas. La "última sesión"
 * es el máximo fin de intervalo de foco (RN-03); si la fuente no lo expone,
 * cae a `endedAt`/`startedAt`. Sin sesiones el nivel es `none` (gris, RF-17/
 * D-13), pero los días se calculan desde la creación para el orden (RN-D2).
 */
export function summarizeHistory(
  sessions: HistorySessionLike[],
  activityCreatedAt: Date,
  now: Date,
): HistoryMetrics {
  let totalMs = 0;
  let lastSessionAt: Date | null = null;
  for (const s of sessions) {
    totalMs += s.totalMs;
    const at = s.lastActivityAt ?? s.endedAt ?? s.startedAt;
    if (lastSessionAt === null || at.getTime() > lastSessionAt.getTime()) {
      lastSessionAt = at;
    }
  }
  const { level: computedLevel, days } = inactivityLevel(
    lastSessionAt ?? activityCreatedAt,
    now,
  );
  return {
    sessionCount: sessions.length,
    totalMs,
    lastSessionAt,
    daysSinceLastActivity: days,
    level: lastSessionAt === null ? "none" : computedLevel,
  };
}

/** Duración legible en español: "45 s", "25 min", "1 h 30 min", "2 h". */
export function formatDuration(ms: number): string {
  if (ms < 60_000) {
    const secs = Math.round(Math.max(0, ms) / 1000);
    return secs >= 60 ? "1 min" : `${secs} s`;
  }
  const totalMin = Math.round(ms / 60_000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}
