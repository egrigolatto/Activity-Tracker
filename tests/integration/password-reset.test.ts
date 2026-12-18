import { afterAll, describe, expect, it, vi } from "vitest";
import { and, eq, isNull, sql } from "drizzle-orm";
import { closeDb, getDb } from "@/db";
import { passwordResetTokens, users } from "@/db/schema";
import { registerUser, verifyCredentials } from "@/server/user-service";
import {
  completePasswordReset,
  hashToken,
  requestPasswordReset,
  RESET_TTL_MINUTES,
} from "@/server/password-reset";
import {
  authenticateMcpToken,
  createMcpToken,
} from "@/server/mcp-token-service";

// Mock del adaptador: capturamos el html del email para extraer el token
// crudo sin red ni consola (el link solo viaja por email, nunca por BD).
const sentEmails: { to: string; subject: string; html: string }[] = [];
vi.mock("@/server/email", () => ({
  sendEmail: async (m: { to: string; subject: string; html: string }) => {
    sentEmails.push(m);
  },
}));

const hasDb = Boolean(process.env.DATABASE_URL);
const emailFor = (tag: string) =>
  `e2e-reset-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.test`;

async function userByEmail(email: string) {
  const [u] = await getDb()
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  return u;
}

function lastToken(): string {
  const m = sentEmails.at(-1)!.html.match(/\/reset-password\/([\w-]+)/);
  if (!m) throw new Error("el email no contiene el link de reset");
  return m[1];
}

afterAll(async () => {
  if (!hasDb) return;
  await getDb().execute(sql`DELETE FROM users WHERE email LIKE 'e2e-reset-%'`);
  await closeDb();
});

describe.skipIf(!hasDb)("reset de contraseña (RF-04)", () => {
  it("hashToken es sha256 hex determinístico de 64", () => {
    const h = hashToken("abc");
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).toBe(hashToken("abc"));
  });

  it("email desconocido: sin fila, sin email, sin error (anti-enumeración)", async () => {
    const before = sentEmails.length;
    await expect(
      requestPasswordReset(emailFor("ghost"), "https://e2e-app.vercel.app"),
    ).resolves.toBeUndefined();
    expect(sentEmails.length).toBe(before);
  });

  it("flujo completo: link único, cambio de pass, revocación de sesiones", async () => {
    const email = emailFor("flow");
    await registerUser({ email, password: "originales1" });
    const user = await userByEmail(email);
    const pat = await createMcpToken(user.id, {
      name: "OpenCode",
      scopes: ["read"],
    });
    if (!pat.ok) throw new Error("createMcpToken");

    await requestPasswordReset(email, "https://e2e-app.vercel.app");
    expect(sentEmails.at(-1)?.to).toBe(email);
    // el link del email respeta el origen de la request (D-31)
    expect(sentEmails.at(-1)?.html).toContain(
      "https://e2e-app.vercel.app/reset-password/",
    );

    // la BD guarda solo el hash
    const [row] = await getDb()
      .select()
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.userId, (await userByEmail(email)).id));
    expect(row.tokenHash).toBe(hashToken(lastToken()));
    expect(row.tokenHash).not.toContain(lastToken());
    expect(row.expiresAt.getTime()).toBeGreaterThan(Date.now());

    const token = lastToken();
    const res = await completePasswordReset(token, "nuevapatron1");
    expect(res.ok).toBe(true);

    const updated = await userByEmail(email);
    expect(updated.sessionVersion).toBe(1); // D-22: sesiones anteriores revocadas
    // la pass vieja ya no autentica, la nueva sí
    expect(await verifyCredentials(email, "originales1")).toBeNull();
    expect(await verifyCredentials(email, "nuevapatron1")).not.toBeNull();

    // segundo uso del mismo token → inválido
    const again = await completePasswordReset(token, "otrapass123");
    expect(again).toEqual({ ok: false, error: "invalid_or_expired" });
    // el reset revoca también los tokens MCP del usuario
    expect(await authenticateMcpToken(pat.data.token)).toBeNull();
  });

  it("vencer el TTL invalida el token", async () => {
    const email = emailFor("ttl");
    await registerUser({ email, password: "originales1" });
    await requestPasswordReset(email, "https://e2e-app.vercel.app");
    const token = lastToken();

    await getDb().execute(
      sql`UPDATE password_reset_tokens SET expires_at = now() - interval '1 minute' WHERE token_hash = ${hashToken(token)}`,
    );
    const res = await completePasswordReset(token, "nuevapatron1");
    expect(res.ok).toBe(false);
  });

  it("pedir un segundo link invalida el primero", async () => {
    const email = emailFor("single");
    await registerUser({ email, password: "originales1" });

    await requestPasswordReset(email, "https://e2e-app.vercel.app");
    const first = lastToken();
    await requestPasswordReset(email, "https://e2e-app.vercel.app");
    const second = lastToken();
    expect(first).not.toBe(second);

    expect((await completePasswordReset(first, "una1234567")).ok).toBe(false);
    expect((await completePasswordReset(second, "otra123456")).ok).toBe(true);
    expect(RESET_TTL_MINUTES).toBeGreaterThan(0);
  });

  it("cuenta solo-Google: no emite token ni email (D-24/RF-04)", async () => {
    const email = emailFor("google");
    const [u] = await getDb()
      .insert(users)
      .values({ email, passwordHash: null, name: "Solo Google" })
      .returning({ id: users.id });
    const before = sentEmails.length;
    await requestPasswordReset(email, "https://e2e-app.vercel.app");
    expect(sentEmails.length).toBe(before);
    const rows = await getDb()
      .select()
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.userId, u.id));
    expect(rows).toHaveLength(0);
  });

  it("consumo concurrente del mismo token: solo uno gana y una sola revocación", async () => {
    const email = emailFor("race-use");
    await registerUser({ email, password: "originales1" });
    await requestPasswordReset(email, "https://e2e-app.vercel.app");
    const token = lastToken();

    const results = await Promise.all([
      completePasswordReset(token, "nuevaClave1"),
      completePasswordReset(token, "nuevaClave2"),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);

    const updated = await userByEmail(email);
    expect(updated.sessionVersion).toBe(1);
    expect(await verifyCredentials(email, "originales1")).toBeNull();
    const worksA = Boolean(await verifyCredentials(email, "nuevaClave1"));
    const worksB = Boolean(await verifyCredentials(email, "nuevaClave2"));
    expect(worksA !== worksB).toBe(true);
  });

  it("dos pedidos concurrentes dejan un solo link vivo", async () => {
    const email = emailFor("race-req");
    await registerUser({ email, password: "originales1" });
    const before = sentEmails.length;
    await Promise.all([
      requestPasswordReset(email, "https://e2e-app.vercel.app"),
      requestPasswordReset(email, "https://e2e-app.vercel.app"),
    ]);
    expect(sentEmails.length).toBe(before + 2);
    const user = await userByEmail(email);
    const active = await getDb()
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.userId, user.id),
          isNull(passwordResetTokens.usedAt),
        ),
      );
    expect(active).toHaveLength(1);
    const tokens = sentEmails.slice(before).map((m) => {
      const found = m.html.match(/\/reset-password\/([\w-]+)/);
      if (!found) throw new Error("email sin link");
      return found[1]!;
    });
    const valid = tokens.filter((t) => hashToken(t) === active[0]!.tokenHash);
    expect(valid).toHaveLength(1);
    const invalid = tokens.find((t) => t !== valid[0])!;
    expect((await completePasswordReset(invalid, "nuevaClave1")).ok).toBe(
      false,
    );
    expect((await completePasswordReset(valid[0]!, "nuevaClave1")).ok).toBe(
      true,
    );
  });
});
