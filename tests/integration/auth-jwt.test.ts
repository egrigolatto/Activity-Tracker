import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDb, getDb } from "@/db";
import { users } from "@/db/schema";
import { hydrateJwtToken } from "@/lib/auth-jwt";

// Reproducción del bug de producción: login OAuth cuyo AdapterUser no trae
// sessionVersion → el JWT debe hidratarla desde BD (si no, el DAL rechaza y
// el usuario vuelve a /login en bucle).

const hasDb = Boolean(process.env.DATABASE_URL);
const email = `e2e-jwt-${Date.now()}@example.test`;
let userId = "";

afterAll(async () => {
  if (!hasDb) return;
  await getDb().delete(users).where(eq(users.email, email));
  await closeDb();
});

describe.skipIf(!hasDb)("hydrateJwtToken (login OAuth, D-22)", () => {
  it("prepara el usuario de prueba", async () => {
    const [u] = await getDb()
      .insert(users)
      .values({ email, name: "JWT Test", sessionVersion: 3 })
      .returning({ id: users.id });
    userId = u.id;
    expect(userId).toBeTruthy();
  });

  it("hidrata sessionVersion desde BD cuando el user de OAuth no la trae", async () => {
    const token = await hydrateJwtToken({}, { id: userId });
    expect(token.id).toBe(userId);
    expect(token.sessionVersion).toBe(3); // claim ya queda congelado en el token
  });

  it("user de Credentials (con versión explícita) no toca la BD", async () => {
    const token = await hydrateJwtToken(
      {},
      {
        id: userId,
        sessionVersion: 7,
      },
    );
    expect(token.sessionVersion).toBe(7);
  });

  it("usuario inexistente vacía el token (sesión muerta)", async () => {
    const token = await hydrateJwtToken(
      {},
      { id: "00000000-0000-4000-8000-000000000000" },
    );
    expect(token.id).toBeUndefined();
    expect(token.sessionVersion).toBeUndefined();
  });

  it("tokens ya hidratados se dejan intactos", async () => {
    const token = await hydrateJwtToken({ id: userId, sessionVersion: 3 });
    expect(token.sessionVersion).toBe(3);
  });
});
