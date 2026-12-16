import type { Phase } from "@/lib/pomodoro-machine";

// Estado operativo del temporizador persistido en la sesión (D-05/RNF-15):
// permite reconstruir fase, ciclo, pausa y restante sin depender del snapshot
// de localStorage (otro navegador, storage limpio, etc.). `deadlineAt` es
// epoch ms calculado por el servidor.
export type SessionTimerState = {
  phase: Phase;
  cycle: number;
  paused: boolean;
  /** fin de la fase en curso; null si está pausada */
  deadlineAt: number | null;
  /** restante congelado al pausar (solo válido si paused=true) */
  pausedRemainingMs: number;
};

export function parseTimerState(raw: unknown): SessionTimerState | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.phase !== "focus" && o.phase !== "short" && o.phase !== "long") {
    return null;
  }
  if (
    typeof o.cycle !== "number" ||
    !Number.isInteger(o.cycle) ||
    o.cycle < 1
  ) {
    return null;
  }
  if (typeof o.paused !== "boolean") return null;
  if (!(o.deadlineAt === null || typeof o.deadlineAt === "number")) return null;
  if (
    typeof o.pausedRemainingMs !== "number" ||
    !Number.isFinite(o.pausedRemainingMs) ||
    o.pausedRemainingMs < 0
  ) {
    return null;
  }
  return {
    phase: o.phase,
    cycle: o.cycle,
    paused: o.paused,
    deadlineAt: o.deadlineAt,
    pausedRemainingMs: o.pausedRemainingMs,
  };
}
