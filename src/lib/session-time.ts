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

/**
 * Ajusta el total efectivo de una lista de intervalos al total confirmado por
 * el usuario tras una interrupción (D-05). Si sobran minutos recorta desde el
 * final (nunca produce intervalos negativos); si faltan, extiende el último
 * intervalo. La validez temporal contra `now` se valida en el servicio.
 */
export function adjustIntervalsToTotal(
  intervals: IntervalView[],
  desiredMs: number,
): IntervalView[] {
  if (intervals.length === 0) return [];
  const target = Math.max(0, desiredMs);
  const durations = intervals.map((i) =>
    Math.max(0, (i.endedAt ?? i.startedAt).getTime() - i.startedAt.getTime()),
  );
  const current = durations.reduce((sum, duration) => sum + duration, 0);
  if (target === current) return intervals.map((i) => ({ ...i }));
  if (target > current) {
    const extra = target - current;
    const lastIdx = intervals.length - 1;
    return intervals.map((interval, idx) => {
      if (idx !== lastIdx) return { ...interval };
      const end = (interval.endedAt ?? interval.startedAt).getTime();
      return { ...interval, endedAt: new Date(end + extra) };
    });
  }
  let excess = current - target;
  const result = intervals.map((i) => ({ ...i }));
  for (let idx = result.length - 1; idx >= 0 && excess > 0; idx--) {
    const interval = result[idx];
    const end = (interval.endedAt ?? interval.startedAt).getTime();
    const duration = Math.max(0, end - interval.startedAt.getTime());
    if (duration === 0) continue;
    const cut = Math.min(duration, excess);
    excess -= cut;
    result[idx] = { ...interval, endedAt: new Date(end - cut) };
  }
  return result;
}

export type ReconcileOutcome =
  | { kind: "continue" }
  | {
      kind: "interrupt";
      /** momento en que se cierra el intervalo abierto */
      closedAt: Date;
      /** ms que se computan del tramo abierto */
      countedMs: number;
    };

/**
 * Recuperación tras un corte. `lastAliveAt` = última señal de vida conocida
 * (inicio del intervalo o último keepalive del navegador — ver D-05/RNF-15).
 * Si la brecha desde entonces ≤ tolerancia, la corrida sigue viva (no se toca
 * el intervalo: una recarga no debe partir un foco en curso). Si es mayor, se
 * corta el crédito en lastAliveAt + tolerancia y la sesión pasa a `interrupted`
 * para confirmación humana — el wall-clock fantasma (pestaña cerrada,
 * suspensión prolongada) nunca se cuenta como concentración (RN-08).
 */
export function reconcileOpenInterval(
  lastAliveAt: Date,
  now: Date,
  toleranceMs: number = DEFAULT_TOLERANCE_MS,
): ReconcileOutcome {
  const gapMs = Math.max(0, now.getTime() - lastAliveAt.getTime());
  if (gapMs <= toleranceMs) {
    return { kind: "continue" };
  }
  return {
    kind: "interrupt",
    closedAt: new Date(lastAliveAt.getTime() + toleranceMs),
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
