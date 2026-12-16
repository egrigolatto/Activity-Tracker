import { describe, expect, it } from "vitest";
import {
  adjustIntervalsToTotal,
  DEFAULT_TOLERANCE_MS,
  effectiveMs,
  finalizeSession,
  reconcileOpenInterval,
} from "@/lib/session-time";

// 100 % de ramas requerido (testing-strategy): cada rama tiene su caso.

const t = (iso: string) => new Date(iso);
const base = t("2026-12-13T12:00:00Z");
const min = (m: number) => new Date(base.getTime() + m * 60_000);

describe("effectiveMs (RN-07/08/13, RN-D5)", () => {
  it("sin intervalos = 0", () => {
    expect(effectiveMs([], base)).toBe(0);
  });

  it("suma intervalos cerrados", () => {
    expect(
      effectiveMs(
        [
          {
            startedAt: t("2026-12-13T12:00:00Z"),
            endedAt: t("2026-12-13T12:25:00Z"),
          },
          {
            startedAt: t("2026-12-13T12:30:00Z"),
            endedAt: t("2026-12-13T12:40:00Z"),
          },
        ],
        base,
      ),
    ).toBe(35 * 60_000);
  });

  it("intervalo abierto cuenta hasta now", () => {
    expect(effectiveMs([{ startedAt: min(-10), endedAt: null }], base)).toBe(
      10 * 60_000,
    );
  });

  it("nunca negativo (end previo a start por clock skew)", () => {
    expect(effectiveMs([{ startedAt: min(5), endedAt: base }], base)).toBe(0);
  });
});

describe("adjustIntervalsToTotal (confirmación de minutos, D-05)", () => {
  it("sin intervalos devuelve lista vacía", () => {
    expect(adjustIntervalsToTotal([], 10_000)).toEqual([]);
  });

  it("mismo total devuelve copia equivalente", () => {
    const intervals = [{ startedAt: min(0), endedAt: min(10) }];
    const out = adjustIntervalsToTotal(intervals, 10 * 60_000);
    expect(out).toEqual(intervals);
    expect(out).not.toBe(intervals);
  });

  it("faltan minutos: extiende el último intervalo (incluso si estaba abierto)", () => {
    const intervals = [
      { startedAt: min(0), endedAt: min(10) },
      { startedAt: min(20), endedAt: null },
    ];
    const out = adjustIntervalsToTotal(intervals, 15 * 60_000);
    expect(out[0]).toEqual(intervals[0]);
    expect(out[1]?.endedAt).toEqual(min(25));
  });

  it("sobran minutos: recorta desde el final sin dejar negativos", () => {
    const two = adjustIntervalsToTotal(
      [
        { startedAt: min(0), endedAt: min(10) },
        { startedAt: min(20), endedAt: min(35) },
        { startedAt: min(40), endedAt: min(40) }, // duración 0 se salta
      ],
      12 * 60_000,
    );
    expect(effectiveMs(two, base)).toBe(12 * 60_000);
    expect(two[0]?.endedAt).toEqual(min(10));
    expect(two[1]?.endedAt).toEqual(min(22));
    expect(two[2]?.endedAt).toEqual(min(40));

    const trimmedWhole = adjustIntervalsToTotal(
      [
        { startedAt: min(0), endedAt: min(5) },
        { startedAt: min(10), endedAt: min(30) },
      ],
      2 * 60_000,
    );
    expect(effectiveMs(trimmedWhole, base)).toBe(2 * 60_000);
    expect(trimmedWhole[0]?.endedAt).toEqual(min(2));
    expect(trimmedWhole[1]?.endedAt).toEqual(min(10));
  });

  it("intervalo abierto en el recorte cuenta 0 al final; total negativo se clampa a 0", () => {
    const withOpen = adjustIntervalsToTotal(
      [
        { startedAt: min(0), endedAt: min(10) },
        { startedAt: min(20), endedAt: null },
      ],
      5 * 60_000,
    );
    expect(withOpen[0]?.endedAt).toEqual(min(5));
    expect(withOpen[1]?.endedAt).toBeNull();

    const zero = adjustIntervalsToTotal(
      [{ startedAt: min(0), endedAt: min(10) }],
      -5_000,
    );
    expect(effectiveMs(zero, base)).toBe(0);
  });
});

describe("reconcileOpenInterval (D-05, RN-D7)", () => {
  it("brecha ≤ tolerancia → continue (una recarga no parte el foco)", () => {
    const lastAlive = min(-3); // volvió a los 3 min
    const r = reconcileOpenInterval(lastAlive, base);
    expect(r.kind).toBe("continue");
    if (r.kind === "continue") return;
    expect.unreachable();
  });

  it("brecha exactamente en el límite → continue (cota inclusiva)", () => {
    expect(
      reconcileOpenInterval(min(-5), base, DEFAULT_TOLERANCE_MS).kind,
    ).toBe("continue");
  });

  it("brecha > tolerancia → interrupt: crédito topado a lastAlive+tolerancia", () => {
    const lastAlive = min(-120); // 2 h sin señal de vida
    const r = reconcileOpenInterval(lastAlive, base);
    expect(r.kind).toBe("interrupt");
    if (r.kind !== "interrupt") throw new Error("esperado interrupt");
    expect(r.countedMs).toBe(DEFAULT_TOLERANCE_MS);
    expect(r.closedAt).toEqual(min(-115)); // lastAlive + 5 min
  });

  it("now anterior a lastAlive (reloj loco) → continue inocuo", () => {
    expect(reconcileOpenInterval(min(10), base).kind).toBe("continue");
  });
});

describe("finalizeSession (botón finalizar, D-07/RN-10)", () => {
  it("sin intervalos: total 0, no saveable (no se guarda sesión vacía)", () => {
    const r = finalizeSession([], base);
    expect(r).toEqual({ totalMs: 0, closeOpenAt: null, saveable: false });
  });

  it("solo cerrados: closeOpenAt null, saveable por total", () => {
    const r = finalizeSession(
      [{ startedAt: min(-20), endedAt: min(-5) }],
      base,
    );
    expect(r.closeOpenAt).toBeNull();
    expect(r.totalMs).toBe(15 * 60_000);
    expect(r.saveable).toBe(true);
  });

  it("con abierto: lo cierra en now y lo incluye", () => {
    const r = finalizeSession(
      [
        { startedAt: min(-25), endedAt: min(-20) },
        { startedAt: min(-10), endedAt: null },
      ],
      base,
    );
    expect(r.closeOpenAt).toEqual(base);
    expect(r.totalMs).toBe(15 * 60_000);
    expect(r.saveable).toBe(true);
  });

  it("abierto en el futuro (skew): cierra en su propio inicio, total 0, no saveable", () => {
    const r = finalizeSession([{ startedAt: min(5), endedAt: null }], base);
    // no se puede cerrar antes de abrir: endedAt = startedAt → 0 ms
    expect(r.closeOpenAt).toEqual(min(5));
    expect(r.totalMs).toBe(0);
    expect(r.saveable).toBe(false);
  });
});
