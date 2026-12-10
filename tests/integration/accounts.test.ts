import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDb, getDb } from "@/db";
import { accounts, users } from "@/db/schema";
import { registerUser } from "@/server/user-service";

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
});
