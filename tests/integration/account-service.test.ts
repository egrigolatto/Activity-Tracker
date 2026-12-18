import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { closeDb, getDb } from "@/db";
import {
  accounts,
  activities,
  categories,
  focusIntervals,
  mcpTokens,
  passwordResetTokens,
  rateLimits,
  sessions,
  users,
} from "@/db/schema";
import { deleteUserAccount, updateUserName } from "@/server/user-service";
import { registerUser } from "@/server/user-service";

// Integración T7.7: edición de nombre y eliminación de cuenta con cascadas.
// Limpia sus filas al final; no toca datos de otros usuarios.

const hasDb = Boolean(process.env.DATABASE_URL);
const createdEmails: string[] = [];
const tempEmail = (tag: string) =>
  `${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;

async function createPasswordUser(tag: string) {
  const email = tempEmail(tag);
  createdEmails.push(email);
  const r = await registerUser({
    email,
    password: "passSeguro1",
    name: "Nombre Inicial",
  });
  if (!r.ok) throw new Error("no se pudo crear usuario de prueba");
  return { id: r.userId, email };
}

afterAll(async () => {
  if (!hasDb) return;
  if (createdEmails.length > 0) {
    await getDb().delete(users).where(inArray(users.email, createdEmails));
  }
  await closeDb();
});

describe.skipIf(!hasDb)("updateUserName (T7.7)", () => {
  it("actualiza el nombre del dueño y permite vaciarlo", async () => {
    const user = await createPasswordUser("prof-upd");
    const r1 = await updateUserName(user.id, { name: "  Nuevo Nombre  " });
    expect(r1).toEqual({ ok: true, data: { name: "Nuevo Nombre" } });

    const [row] = await getDb()
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, user.id));
    expect(row.name).toBe("Nuevo Nombre");

    const r2 = await updateUserName(user.id, { name: "   " });
    expect(r2).toEqual({ ok: true, data: { name: null } });
  });

  it("rechaza nombre inválido y usuario inexistente", async () => {
    const user = await createPasswordUser("prof-bad");
    const bad = await updateUserName(user.id, { name: "x".repeat(81) });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toBe("invalid_input");

    const missing = await updateUserName(randomUUID(), { name: "Ana" });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error).toBe("not_found");
  });
});

describe.skipIf(!hasDb)("deleteUserAccount (T7.7)", () => {
  it("exige email coincidente y contraseña correcta antes de borrar", async () => {
    const user = await createPasswordUser("del-guard");

    const mismatch = await deleteUserAccount(user.id, {
      confirmEmail: "otro@example.test",
      password: "passSeguro1",
    });
    expect(mismatch.ok).toBe(false);
    if (!mismatch.ok) {
      expect(mismatch.error).toBe("email_mismatch");
      expect(mismatch.fieldErrors?.confirmEmail).toBeDefined();
    }

    const noPassword = await deleteUserAccount(user.id, {
      confirmEmail: user.email,
      password: "",
    });
    expect(noPassword.ok).toBe(false);
    if (!noPassword.ok) expect(noPassword.error).toBe("invalid_password");

    const wrongPassword = await deleteUserAccount(user.id, {
      confirmEmail: user.email,
      password: "incorrecta1",
    });
    expect(wrongPassword.ok).toBe(false);
    if (!wrongPassword.ok) expect(wrongPassword.error).toBe("invalid_password");

    // nada de lo anterior borró la cuenta
    const [still] = await getDb()
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, user.id));
    expect(still).toBeDefined();
  });

  it("borra la cuenta y todos los datos asociados en cascada", async () => {
    const user = await createPasswordUser("del-cascade");
    const other = await createPasswordUser("del-other");
    const db = getDb();

    const [cat] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.slug, "proyecto"))
      .limit(1);
    const [activity] = await db
      .insert(activities)
      .values({ userId: user.id, categoryId: cat.id, name: "Actividad" })
      .returning({ id: activities.id });
    const sessionId = randomUUID();
    const now = new Date();
    await db.insert(sessions).values({
      id: sessionId,
      userId: user.id,
      activityId: activity.id,
      mode: "custom",
      status: "completed",
      startedAt: now,
      lastSeenAt: now,
      endedAt: now,
    });
    await db.insert(focusIntervals).values({
      sessionId,
      startedAt: now,
      endedAt: new Date(now.getTime() + 60_000),
    });
    await db.insert(accounts).values({
      userId: user.id,
      type: "oauth",
      provider: "google",
      providerAccountId: `google-${user.id}`,
    });
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await db.insert(mcpTokens).values({
      userId: user.id,
      name: "Token",
      tokenPrefix: "atmcp_test",
      tokenHash: `hash-${suffix}`,
      scopes: ["read"],
    });
    await db.insert(passwordResetTokens).values({
      userId: user.id,
      tokenHash: `reset-${suffix}`,
      expiresAt: new Date(Date.now() + 60_000),
    });
    await db.insert(rateLimits).values([
      { key: `login:account:${user.email}`, count: 1 },
      { key: `reset:${user.email}`, count: 1 },
    ]);

    const r = await deleteUserAccount(user.id, {
      confirmEmail: user.email.toUpperCase(),
      password: "passSeguro1",
    });
    expect(r).toEqual({ ok: true });

    const [gone] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, user.id));
    expect(gone).toBeUndefined();
    for (const table of [
      activities,
      sessions,
      focusIntervals,
      accounts,
      mcpTokens,
      passwordResetTokens,
    ]) {
      const rows = await db.select().from(table);
      expect(
        rows.some((row) => "userId" in row && row.userId === user.id),
      ).toBe(false);
    }
    const [activityGone] = await db
      .select({ id: activities.id })
      .from(activities)
      .where(eq(activities.id, activity.id));
    expect(activityGone).toBeUndefined();
    const [intervalGone] = await db
      .select({ id: focusIntervals.id })
      .from(focusIntervals)
      .where(eq(focusIntervals.sessionId, sessionId));
    expect(intervalGone).toBeUndefined();
    const rateKeys = await db
      .select({ key: rateLimits.key })
      .from(rateLimits)
      .where(
        inArray(rateLimits.key, [
          `login:account:${user.email}`,
          `reset:${user.email}`,
        ]),
      );
    expect(rateKeys).toHaveLength(0);

    // el otro usuario sigue intacto
    const [otherStill] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, other.id));
    expect(otherStill).toBeDefined();
  });

  it("cuenta solo-Google se elimina solo con confirmar el email", async () => {
    const email = tempEmail("del-google");
    createdEmails.push(email);
    const [row] = await getDb()
      .insert(users)
      .values({ email, name: "Solo Google" })
      .returning({ id: users.id });

    const r = await deleteUserAccount(row.id, {
      confirmEmail: email,
      password: "",
    });
    expect(r).toEqual({ ok: true });
    const [gone] = await getDb()
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, row.id));
    expect(gone).toBeUndefined();
  });
});
