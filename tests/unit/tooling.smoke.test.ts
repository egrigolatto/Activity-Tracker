import { describe, expect, it } from "vitest";

// Valida el harness de tests (T1.2). Se reemplaza por tests de dominio
// desde T1.3 (smoke de conexión BD) — ver docs/development/testing-strategy.md.
describe("tooling", () => {
  it("ejecuta TypeScript bajo Vitest", () => {
    const sum = (a: number, b: number): number => a + b;
    expect(sum(2, 3)).toBe(5);
  });
});
