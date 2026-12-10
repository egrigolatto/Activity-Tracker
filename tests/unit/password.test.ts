import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/password";

// Unitarias del util de hash (T2.1b). Sin BD ni Next: dominio puro.

describe("hashPassword (argon2id, D-16)", () => {
  it("produce un hash PHC con argon2id y los params OWASP", async () => {
    const h = await hashPassword("secreta-42");
    expect(h.startsWith("$argon2id$v=19$m=19456,t=2,p=1$")).toBe(true);
  });

  it("satea por defecto: dos hashes del mismo password difieren", async () => {
    const [a, b] = await Promise.all([
      hashPassword("mismo-pass"),
      hashPassword("mismo-pass"),
    ]);
    expect(a).not.toBe(b);
    expect(await verifyPassword(a, "mismo-pass")).toBe(true);
    expect(await verifyPassword(b, "mismo-pass")).toBe(true);
  });
});

describe("verifyPassword", () => {
  it("acepta la contraseña correcta y rechaza la incorrecta", async () => {
    const h = await hashPassword("Sals&Pepe1");
    expect(await verifyPassword(h, "Sals&Pepe1")).toBe(true);
    expect(await verifyPassword(h, "sals&pepe1")).toBe(false);
  });

  it("no lanza con stored vacío (cuentas Google, D-24) ni con hash corrupto", async () => {
    expect(await verifyPassword(null, "x")).toBe(false);
    expect(await verifyPassword(undefined, "x")).toBe(false);
    expect(await verifyPassword("no-es-un-hash", "x")).toBe(false);
  });
});
