import { describe, expect, it } from "vitest";
import {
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
