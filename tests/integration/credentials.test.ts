import { afterAll, describe, expect, it } from "vitest";
import { inArray } from "drizzle-orm";
import { closeDb, getDb } from "@/db";
import { users } from "@/db/schema";
import { registerUser, verifyCredentials } from "@/server/user-service";

// Integración T2.2a: verificación de credenciales contra Neon real.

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

describe.skipIf(!hasDb)("verifyCredentials", () => {
  const password = "passSeguro1";

  it("credenciales correctas devuelven id + sessionVersion", async () => {
    const email = tempEmail("login-ok");
    createdEmails.push(email);
    await registerUser({ email, password });

    const user = await verifyCredentials(` ${email.toUpperCase()} `, password);
    expect(user).not.toBeNull();
    expect(user?.email).toBe(email); // normalización aplicada en la busca
    expect(user?.sessionVersion).toBe(0);
  });

  it("password incorrecta o email inexistente → null (mismo tipo de resultado)", async () => {
    const email = tempEmail("login-bad");
    createdEmails.push(email);
    await registerUser({ email, password });

    expect(await verifyCredentials(email, "passIncorrecta9")).toBeNull();
    expect(await verifyCredentials(tempEmail("nope"), password)).toBeNull();
  });

  it("cuenta Google pura (password_hash null) no autentica por credenciales", async () => {
    const email = tempEmail("login-google");
    createdEmails.push(email);
    await getDb()
      .insert(users)
      .values({ email, passwordHash: null, name: "Solo Google" });

    expect(await verifyCredentials(email, "cualquierPass1")).toBeNull();
  });
});
