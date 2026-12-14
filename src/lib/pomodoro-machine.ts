// Máquina de fases del Pomodoro — pura, sin relojes internos ni副作用.
// El componente UI la driving con NOW local solo para MOSTRAR; la verdad de
// tiempo work la tiene el servidor (session-time + sessions). Defaults D-13
// de config 25/5/15/4; todo configurable (source-brief §3.5).

import type { PomodoroConfig } from "@/server/session-service";

export type Phase = "focus" | "short" | "long";

export type MachineState = {
  phase: Phase;
  /** ciclo de concentración en curso, 1-based */
  cycle: number;
};

export function phaseDurationMs(phase: Phase, config: PomodoroConfig): number {
  const m =
    phase === "focus"
      ? config.focusMin
      : phase === "short"
        ? config.shortMin
        : config.longMin;
  return m * 60_000;
}

/**
 * Transición al vencer la fase actual:
 * focus→ (cycle==cycles ? long : short); short→focus(ciclo+1); long→focus(1).
 */
export function nextPhase(
  state: MachineState,
  config: PomodoroConfig,
): MachineState {
  switch (state.phase) {
    case "focus":
      return state.cycle >= config.cycles
        ? { phase: "long", cycle: state.cycle }
        : { phase: "short", cycle: state.cycle };
    case "short":
      return { phase: "focus", cycle: state.cycle + 1 };
    case "long":
      return { phase: "focus", cycle: 1 };
  }
}

/** Pausar NO cambia la fase: solo congela el reloj de display (RN-08). */
export type TimerSnapshot = MachineState & {
  /** epoch ms del deadline de la fase o del resume; null = sin corrida */
  deadlineAt: number | null;
  paused: boolean;
};

/**
 * Ms restantes de la fase dado now; 0 si pausado/sin deadline.
 * `pausedRemaining` conserva lo que quedaba al pausar (el timer NO corre en
 * pausa, RN-08 — ni en display ni en BD porque no hay intervalo abierto).
 */
export function remainingMs(
  snapshot: TimerSnapshot,
  now: number,
  pausedRemaining: number,
): number {
  if (snapshot.paused || snapshot.deadlineAt === null) return pausedRemaining;
  return Math.max(0, snapshot.deadlineAt - now);
}

/** Restante como mm:ss para el display (piso, nunca negativo). */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
