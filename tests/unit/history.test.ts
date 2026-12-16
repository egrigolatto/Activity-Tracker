import { describe, expect, it } from "vitest";
import {
  formatDuration,
  summarizeHistory,
  type HistorySessionLike,
} from "@/lib/history";

const NOW = new Date("2026-12-15T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

function at(daysAgo: number, minutes = 0): Date {
  return new Date(NOW.getTime() - daysAgo * DAY + minutes * 60_000);
}

function session(
  daysAgo: number,
  totalMin: number,
  opts: { ended?: boolean } = {},
): HistorySessionLike {
  const start = at(daysAgo, -totalMin);
  return {
    startedAt: start,
    endedAt: opts.ended === false ? null : at(daysAgo),
    totalMs: totalMin * 60_000,
  };
}

describe("summarizeHistory (RF-29/30, RNF-12)", () => {
  it("sin sesiones: nivel none (gris), días desde creación para orden (RN-D2)", () => {
    const m = summarizeHistory([], at(10), NOW);
    expect(m).toEqual({
      sessionCount: 0,
      totalMs: 0,
      lastSessionAt: null,
      daysSinceLastActivity: 10,
      level: "none",
    });
    const fresh = summarizeHistory([], at(0), NOW);
    expect(fresh.daysSinceLastActivity).toBe(0);
    expect(fresh.level).toBe("none");
  });

  it("suma totalMs y toma la última por endedAt, sin importar el orden", () => {
    const m = summarizeHistory(
      [session(2, 25), session(10, 15), session(5, 40)],
      at(30),
      NOW,
    );
    expect(m.sessionCount).toBe(3);
    expect(m.totalMs).toBe(80 * 60_000);
    expect(m.lastSessionAt).toEqual(at(2));
    expect(m.daysSinceLastActivity).toBe(2);
    expect(m.level).toBe("green");
  });

  it("fallback a startedAt si endedAt es null", () => {
    const m = summarizeHistory(
      [session(20, 10, { ended: false })],
      at(60),
      NOW,
    );
    expect(m.lastSessionAt).toEqual(at(20, -10));
    expect(m.daysSinceLastActivity).toBe(20);
    expect(m.level).toBe("yellow");
  });

  it("prioriza lastActivityAt (fin del último intervalo) sobre endedAt", () => {
    const s = {
      ...session(2, 30),
      // sesión cerrada durante un descanso posterior: el foco terminó antes
      endedAt: at(2, 5),
      lastActivityAt: at(2, -1),
    };
    const m = summarizeHistory([s], at(30), NOW);
    expect(m.lastSessionAt).toEqual(at(2, -1));
  });

  it("umbral rojo > 21 días", () => {
    const m = summarizeHistory([session(25, 30)], at(60), NOW);
    expect(m.daysSinceLastActivity).toBe(25);
    expect(m.level).toBe("red");
  });
});

describe("formatDuration", () => {
  it("segundos, minutos, horas y combinado", () => {
    expect(formatDuration(0)).toBe("0 s");
    expect(formatDuration(45_000)).toBe("45 s");
    expect(formatDuration(59_600)).toBe("1 min");
    expect(formatDuration(60_000)).toBe("1 min");
    expect(formatDuration(25 * 60_000)).toBe("25 min");
    expect(formatDuration(60 * 60_000)).toBe("1 h");
    expect(formatDuration(90 * 60_000)).toBe("1 h 30 min");
    expect(formatDuration(-500)).toBe("0 s");
  });
});
