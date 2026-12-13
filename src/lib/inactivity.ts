// Cálculos de inactividad del dashboard — puros, con reloj inyectable
// (testing-strategy: el dominio no lee relojes globales). RF-13/15/17, D-13.

export type InactivityLevel = "none" | "green" | "yellow" | "red";

export const INACTIVITY_THRESHOLDS = {
  greenMaxDays: 7, // verde ≤ 7
  yellowMaxDays: 21, // amarillo 8–21, rojo > 21 (umbrales calibrables, P-04)
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Días completos transcurridos (piso). `lastActivityAt=null` → sin sesiones (RN-D2). */
export function daysSince(lastActivityAt: Date | null, now: Date): number {
  if (!lastActivityAt) return 0;
  const diff = now.getTime() - lastActivityAt.getTime();
  return Math.max(0, Math.floor(diff / DAY_MS));
}

/**
 * Nivel del indicador: gris hasta la primera sesión (RN-02/RN-D2); después
 * verde/amarillo/rojo según umbrales.
 */
export function inactivityLevel(
  lastActivityAt: Date | null,
  now: Date,
  thresholds = INACTIVITY_THRESHOLDS,
): { level: InactivityLevel; days: number } {
  if (!lastActivityAt) return { level: "none", days: 0 };
  const days = daysSince(lastActivityAt, now);
  const level: InactivityLevel =
    days <= thresholds.greenMaxDays
      ? "green"
      : days <= thresholds.yellowMaxDays
        ? "yellow"
        : "red";
  return { level, days };
}
