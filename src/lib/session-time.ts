// Núcleo puro de tiempo de sesión — D-05/D-07/D-08 (RN-07..10/RN-D5).
// Sin BD, sin Date.now() interno: reloj inyectado SIEMPRE (RNF-15 y
// testing-strategy: 100 % de ramas acá es requisito). Toda regla temporal del
// dominio vive en este módulo; el servicio solo persiste sus decisiones.

export const DEFAULT_TOLERANCE_MS = 5 * 60_000; // 5 min (RN-D7)

export type IntervalView = {
  startedAt: Date;
  /** null = concentración en curso */
  endedAt: Date | null;
};

/**
 * Ms efectivos: Σ(cerrados) + abierto hasta `now`. Nunca negativo
 * (defensivo ante clock skew del cliente al enviar eventos).
 */
export function effectiveMs(intervals: IntervalView[], now: Date): number {
  let total = 0;
  for (const i of intervals) {
    const end = i.endedAt ?? now;
    total += Math.max(0, end.getTime() - i.startedAt.getTime());
  }
  return total;
}

export type ReconcileOutcome = {
  kind: "close" | "interrupt";
  /** momento en que se cierra el intervalo abierto */
  closedAt: Date;
  /** ms que se computan del tramo abierto */
  countedMs: number;
};

/**
 * Recuperación tras un corte: si la brecha desde que quedó abierto el
 * intervalo ≤ tolerancia, se cierra en `now` (el usuario volvió: no se le
 * castiga) y la sesión sigue running. Si es mayor, se corta el crédito al
 * inicio del intervalo + tolerancia y la sesión pasa a `interrupted` para
 * confirmación humana — el wall-clock fantasma (pestaña cerrada, suspensión)
 * nunca se cuenta como concentración (RN-08).
 */
export function reconcileOpenInterval(
  openStartedAt: Date,
  now: Date,
  toleranceMs: number = DEFAULT_TOLERANCE_MS,
): ReconcileOutcome {
  const gapMs = Math.max(0, now.getTime() - openStartedAt.getTime());
  if (gapMs <= toleranceMs) {
    return { kind: "close", closedAt: now, countedMs: gapMs };
  }
  return {
    kind: "interrupt",
    closedAt: new Date(openStartedAt.getTime() + toleranceMs),
    countedMs: toleranceMs,
  };
}

export type FinalizeResult = {
  /** total efectivo de la corrida, contando el abierto hasta `now` */
  totalMs: number;
  /** endedAt a persistir en el intervalo abierto, o null si no hay */
  closeOpenAt: Date | null;
  /** D-07/RN-10: con 0 tiempo efectivo la sesión NO se guarda */
  saveable: boolean;
};

/** Cierre manual de la corrida (botón "finalizar"), con o sin tiempo. */
export function finalizeSession(
  intervals: IntervalView[],
  now: Date,
): FinalizeResult {
  const open = intervals.find((i) => i.endedAt === null) ?? null;
  const closeOpenAt = open
    ? new Date(Math.max(open.startedAt.getTime(), now.getTime()))
    : null;
  const totalMs = effectiveMs(
    closeOpenAt && open
      ? intervals.map((i) => (i === open ? { ...i, endedAt: closeOpenAt } : i))
      : intervals,
    now,
  );
  return { totalMs, closeOpenAt, saveable: totalMs > 0 };
}
