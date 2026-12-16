import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDb, getDb } from "@/db";
import { accounts, users } from "@/db/schema";
import { isGoogleLinkAllowed, registerUser } from "@/server/user-service";

// Integración T2.7: tabla accounts compatible con el adapter de Auth.js.

const hasDb = Boolean(process.env.DATABASE_URL);
const email = `e2e-acc-${Date.now()}@example.test`;

afterAll(async () => {
  if (!hasDb) return;
  await getDb().delete(users).where(eq(users.email, email));
  await closeDb();
});

describe.skipIf(!hasDb)("tabla accounts (adapter OAuth)", () => {
  it("enlaza proveedor y caduca con el usuario", async () => {
    const db = getDb();
    const reg = await registerUser({ email, password: "passSeguro1" });
    expect(reg.ok).toBe(true);
    if (!reg.ok) return;

    await db.insert(accounts).values({
      userId: reg.userId,
      type: "oauth",
      provider: "google",
      providerAccountId: `google-${Date.now()}`,
      access_token: null,
    });

    const rows = await db
      .select()
      .from(accounts)
      .where(eq(accounts.userId, reg.userId));
    expect(rows).toHaveLength(1);
    expect(rows[0].provider).toBe("google");

    // borrado en cascada (RN/D-08): eliminar el usuario se lleva los enlaces
    await db.delete(users).where(eq(users.id, reg.userId));
    const after = await db
      .select()
      .from(accounts)
      .where(eq(accounts.userId, reg.userId));
    expect(after).toHaveLength(0);
  });

  it("política anti pre-hijacking: bloquea auto-link de cuenta local sin verificar", async () => {
    const db = getDb();
    const local = `e2e-acc-local-${Date.now()}@example.test`;
    const googleOnly = `e2e-acc-google-${Date.now()}@example.test`;
    const fresh = `e2e-acc-fresh-${Date.now()}@example.test`;
    try {
      // Nuevo email: Google crea cuenta normalmente.
      expect(await isGoogleLinkAllowed(fresh)).toBe(true);

      // Cuenta local con contraseña y emailVerified null: NO se auto-vincula.
      const reg = await registerUser({ email: local, password: "passSeguro1" });
      if (!reg.ok) throw new Error("registro local");
      expect(await isGoogleLinkAllowed(local)).toBe(false);

      // Si ya existía un vínculo Google (legacy), puede seguir entrando.
      await db.insert(accounts).values({
        userId: reg.userId,
        type: "oauth",
        provider: "google",
        providerAccountId: `google-legacy-${Date.now()}`,
      });
      expect(await isGoogleLinkAllowed(local)).toBe(true);

      // Cuenta solo-Google: no hay contraseña local que secuestrar.
      await db.insert(users).values({ email: googleOnly, passwordHash: null });
      expect(await isGoogleLinkAllowed(googleOnly)).toBe(true);
    } finally {
      await db
        .delete(users)
        .where(eq(users.email, local))
        .catch(() => undefined);
      await db.delete(users).where(eq(users.email, googleOnly));
      await db.delete(users).where(eq(users.email, fresh));
    }
  });
});
