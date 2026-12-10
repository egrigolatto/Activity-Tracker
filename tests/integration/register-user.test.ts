import { afterAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { closeDb, getDb } from "@/db";
import { users } from "@/db/schema";
import { registerUser } from "@/server/user-service";

// Integración T2.1c: registro real contra Neon. Limpia sus filas al final.

const hasDb = Boolean(process.env.DATABASE_URL);
const createdEmails: string[] = [];
const tempEmail = (tag: string) =>
  `${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;

afterAll(async () => {
  if (!hasDb) return;
  if (createdEmails.length > 0) {
    await getDb().delete(users).where(inArray(users.email, createdEmails));
  }
  await closeDb();
});

describe.skipIf(!hasDb)("registerUser", () => {
  it("crea usuario con argon2id y email normalizado", async () => {
    const email = tempEmail("ok");
    createdEmails.push(email);
    const result = await registerUser({
      name: "Test",
      email: email.toUpperCase(),
      password: "passSeguro1",
    });
    expect(result.ok).toBe(true);

    const [row] = await getDb()
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    expect(row).toBeDefined();
    expect(row.email).toBe(email); // quedó en minúsculas
    expect(row.passwordHash?.startsWith("$argon2id$")).toBe(true);
  });

  it("email duplicado → email_taken sin escribir segunda fila", async () => {
    const email = tempEmail("dup");
    createdEmails.push(email);
    const first = await registerUser({ email, password: "passSeguro1" });
    expect(first.ok).toBe(true);

    const second = await registerUser({ email, password: "passSeguro2" });
    expect(second.ok).toBe(false);
    if (!second.ok) {
      expect(second.error).toBe("email_taken");
      expect(second.fieldErrors?.email?.[0]).toMatch(/ya está registrado/);
    }
  });

  it("input inválido no toca la BD", async () => {
    const result = await registerUser({
      email: "malo",
      password: "corta1",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("invalid_input");
      expect(result.fieldErrors?.email).toBeDefined();
      expect(result.fieldErrors?.password).toBeDefined();
    }
  });
});
