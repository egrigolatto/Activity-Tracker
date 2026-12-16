import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema } from "@/lib/validations/auth";

describe("registerSchema (RF-01)", () => {
  const valid = {
    name: "Ana",
    email: "ana@example.com",
    password: "claveSegura9",
  };

  it("acepta datos válidos y normaliza email a minúsculas", () => {
    const parsed = registerSchema.parse({
      ...valid,
      email: "  Ana@Example.COM ",
    });
    expect(parsed.email).toBe("ana@example.com");
  });

  it("rechaza email inválido o vacío", () => {
    expect(registerSchema.safeParse({ ...valid, email: "no-es" }).success).toBe(
      false,
    );
    expect(registerSchema.safeParse({ ...valid, email: "" }).success).toBe(
      false,
    );
  });

  it("política de contraseña: ≥10, con letra y dígito", () => {
    const fails = [
      "corta1", // <10
      "sinDigitoOOOO", // sin dígito
      "1234567890", // sin letra
    ];
    for (const password of fails) {
      expect(registerSchema.safeParse({ ...valid, password }).success).toBe(
        false,
      );
    }
    expect(
      registerSchema.safeParse({ ...valid, password: "correcta123" }).success,
    ).toBe(true);
  });

  it("login acota largo de email y contraseña (RNF-04)", () => {
    expect(
      loginSchema.safeParse({
        email: `${"a".repeat(250)}@example.com`,
        password: "x",
      }).success,
    ).toBe(false);
    expect(
      loginSchema.safeParse({
        email: "ana@example.com",
        password: "x".repeat(129),
      }).success,
    ).toBe(false);
  });

  it("nombre vacío pasa a undefined (campos opcionales del form)", () => {
    const parsed = registerSchema.parse({ ...valid, name: "   " });
    expect(parsed.name).toBeUndefined();
  });
});
