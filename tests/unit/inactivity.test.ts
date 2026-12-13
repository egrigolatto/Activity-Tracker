import { describe, expect, it } from "vitest";
import { daysSince, inactivityLevel } from "@/lib/inactivity";

// D-13/RF-17 con reloj inyectado: sin Date.now() real en el dominio.

const now = new Date("2026-12-13T12:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);

describe("daysSince (RF-13, RN-04)", () => {
  it("piso de días completos y sin sesiones = 0", () => {
    expect(daysSince(now, now)).toBe(0);
    expect(daysSince(daysAgo(1.5), now)).toBe(1);
    expect(daysSince(daysAgo(30), now)).toBe(30);
    expect(daysSince(null, now)).toBe(0);
  });

  it("nunca negativo (reloj adelanto/clock skew)", () => {
    expect(daysSince(new Date(now.getTime() + 3 * 86_400_000), now)).toBe(0);
  });
});

describe("inactivityLevel (RF-17, D-13)", () => {
  it("gris sin sesiones (RN-D2)", () => {
    expect(inactivityLevel(null, now)).toEqual({ level: "none", days: 0 });
  });

  it("verde ≤7, amarillo 8–21, rojo >21", () => {
    expect(inactivityLevel(daysAgo(0), now).level).toBe("green");
    expect(inactivityLevel(daysAgo(7), now).level).toBe("green");
    expect(inactivityLevel(daysAgo(8), now).level).toBe("yellow");
    expect(inactivityLevel(daysAgo(21), now).level).toBe("yellow");
    expect(inactivityLevel(daysAgo(22), now).level).toBe("red");
    expect(inactivityLevel(daysAgo(400), now).level).toBe("red");
  });

  it("umbrales configurables", () => {
    const custom = { greenMaxDays: 2, yellowMaxDays: 5 };
    expect(inactivityLevel(daysAgo(3), now, custom).level).toBe("yellow");
    expect(inactivityLevel(daysAgo(6), now, custom).level).toBe("red");
  });
});
