import { describe, expect, it } from "vitest";
import { isSessionVersionValid } from "@/server/user-service";

// D-22: la sesión JWE solo es válida si su claim coincide con la columna BD.

describe("isSessionVersionValid", () => {
  it("válida solo con igualdad numérica exacta", () => {
    expect(isSessionVersionValid({ sessionVersion: 3 }, 3)).toBe(true);
    expect(isSessionVersionValid({ sessionVersion: 3 }, 2)).toBe(false); // revocada (password reset)
    expect(isSessionVersionValid({ sessionVersion: 3 }, undefined)).toBe(false); // token sin claim (manipulado/viejo)
  });

  it("cuenta nueva (versión 0) no es undefined", () => {
    expect(isSessionVersionValid({ sessionVersion: 0 }, 0)).toBe(true);
  });
});
