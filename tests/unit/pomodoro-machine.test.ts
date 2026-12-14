import { describe, expect, it } from "vitest";
import {
  formatClock,
  nextPhase,
  phaseDurationMs,
  remainingMs,
  type MachineState,
  type TimerSnapshot,
} from "@/lib/pomodoro-machine";
import type { PomodoroConfig } from "@/server/session-service";

const config: PomodoroConfig = {
  focusMin: 25,
  shortMin: 5,
  longMin: 15,
  cycles: 4,
};

describe("nextPhase (transiciones de fase, source-brief §3.5)", () => {
  it("focus cortos → descanso corto hasta el último ciclo", () => {
    expect(nextPhase({ phase: "focus", cycle: 1 }, config)).toEqual({
      phase: "short",
      cycle: 1,
    });
    expect(nextPhase({ phase: "short", cycle: 1 }, config)).toEqual({
      phase: "focus",
      cycle: 2,
    });
  });

  it("último focus → descanso largo; largo reinicia ciclo", () => {
    expect(nextPhase({ phase: "focus", cycle: 4 }, config)).toEqual({
      phase: "long",
      cycle: 4,
    });
    expect(nextPhase({ phase: "long", cycle: 4 }, config)).toEqual({
      phase: "focus",
      cycle: 1,
    });
  });

  it("ciclos configurables (cycles=2)", () => {
    const two = { ...config, cycles: 2 };
    expect(nextPhase({ phase: "focus", cycle: 2 }, two).phase).toBe("long");
  });
});

describe("phaseDurationMs / remainingMs / formatClock", () => {
  it("duraciones por fase", () => {
    expect(phaseDurationMs("focus", config)).toBe(25 * 60_000);
    expect(phaseDurationMs("short", config)).toBe(5 * 60_000);
    expect(phaseDurationMs("long", config)).toBe(15 * 60_000);
  });

  const snap = (over: Partial<TimerSnapshot> = {}): TimerSnapshot => ({
    phase: "focus",
    cycle: 1,
    deadlineAt: 10_000,
    paused: false,
    ...over,
  });

  it("restante con reloj inyectado; cero al vencer", () => {
    expect(remainingMs(snap(), 4_000, 0)).toBe(6_000);
    expect(remainingMs(snap(), 12_000, 0)).toBe(0);
  });

  it("pausado conserva el restante congelado (RN-08)", () => {
    expect(remainingMs(snap({ paused: true }), 4_000, 7_000)).toBe(7_000);
    expect(remainingMs(snap({ deadlineAt: null }), 0, 1_000)).toBe(1_000);
  });

  it("formato mm:ss estable y sin negativos", () => {
    expect(formatClock(61_000)).toBe("01:01");
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(-5)).toBe("00:00");
    expect(formatClock(1500_000)).toBe("25:00");
  });
});
