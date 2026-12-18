import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDb, getDb } from "@/db";
import { mcpTokens, users } from "@/db/schema";
import {
  authenticateMcpToken,
  createMcpToken,
  listMcpTokens,
  revokeMcpToken,
} from "@/server/mcp-token-service";
import { hashMcpToken } from "@/lib/mcp-token";

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
let userA = "";
let userB = "";

beforeAll(async () => {
  if (!hasDb) return;
  const [a, b] = await getDb()
    .insert(users)
    .values([
      { email: `e2e-mcp-a-${stamp}@example.test` },
      { email: `e2e-mcp-b-${stamp}@example.test` },
    ])
    .returning({ id: users.id });
  userA = a!.id;
  userB = b!.id;
});

afterAll(async () => {
  if (!hasDb) return;
  await getDb().delete(users).where(eq(users.id, userA));
  await getDb().delete(users).where(eq(users.id, userB));
  await closeDb();
});

describe.skipIf(!hasDb)("mcp-token-service (PAT)", () => {
  it("crea token, guarda solo hash, lista metadatos y autentica con scopes", async () => {
    const created = await createMcpToken(userA, {
      name: "OpenCode local",
      scopes: ["read", "write"],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const raw = created.data.token;
    expect(raw.startsWith("atmcp_")).toBe(true);

    const [stored] = await getDb()
      .select()
      .from(mcpTokens)
      .where(eq(mcpTokens.id, created.data.record.id));
    expect(stored?.tokenHash).toBe(hashMcpToken(raw));
    expect(stored?.tokenHash).not.toBe(raw);
    expect(stored?.scopes).toEqual(["read", "write"]);

    const listed = await listMcpTokens(userA);
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({
      name: "OpenCode local",
      scopes: ["read", "write"],
    });
    expect("token" in listed[0]!).toBe(false);
    expect("tokenHash" in listed[0]!).toBe(false);

    const auth = await authenticateMcpToken(raw);
    expect(auth).toMatchObject({
      tokenId: created.data.record.id,
      userId: userA,
      scopes: ["read", "write"],
    });
    expect(await authenticateMcpToken("atmcp_inventado")).toBeNull();
    expect(await authenticateMcpToken(null)).toBeNull();
    expect(await authenticateMcpToken(raw)).not.toBeNull();

    const [touched] = await getDb()
      .select({ lastUsedAt: mcpTokens.lastUsedAt })
      .from(mcpTokens)
      .where(eq(mcpTokens.id, created.data.record.id));
    expect(touched?.lastUsedAt).not.toBeNull();

    // revocar desde otro usuario no afecta el token
    const foreign = await revokeMcpToken(userB, created.data.record.id);
    expect(!foreign.ok && foreign.error === "not_found").toBe(true);
    expect(await authenticateMcpToken(raw)).not.toBeNull();

    const revoked = await revokeMcpToken(userA, created.data.record.id);
    expect(revoked.ok).toBe(true);
    expect(await authenticateMcpToken(raw)).toBeNull();
    expect(await listMcpTokens(userA)).toHaveLength(0);
  });

  it("validación de scopes/nombre y expiración", async () => {
    const emptyName = await createMcpToken(userA, {
      name: "   ",
      scopes: ["read"],
    });
    expect(!emptyName.ok && emptyName.error === "invalid_input").toBe(true);

    const writeOnly = await createMcpToken(userA, {
      name: "sin lectura",
      scopes: ["write"],
    });
    expect(!writeOnly.ok && writeOnly.error === "invalid_input").toBe(true);

    const created = await createMcpToken(userA, {
      name: "Solo lectura",
      scopes: ["read"],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect((await authenticateMcpToken(created.data.token))?.scopes).toEqual([
      "read",
    ]);

    await getDb()
      .update(mcpTokens)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(mcpTokens.id, created.data.record.id));
    expect(await authenticateMcpToken(created.data.token)).toBeNull();
    expect(await listMcpTokens(userA)).toHaveLength(0);
  });
});
