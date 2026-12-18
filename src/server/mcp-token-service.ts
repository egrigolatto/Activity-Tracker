import "server-only";
import { and, desc, eq, gt, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { mcpTokens } from "@/db/schema";
import {
  generateMcpToken,
  hashMcpToken,
  isMcpTokenFormat,
  MCP_SCOPES,
  mcpTokenPrefix,
  type McpScope,
} from "@/lib/mcp-token";

export type McpTokenSummary = {
  id: string;
  name: string;
  tokenPrefix: string;
  scopes: McpScope[];
  createdAt: Date;
  lastUsedAt: Date | null;
  expiresAt: Date | null;
};

export type McpAuthContext = {
  tokenId: string;
  userId: string;
  scopes: McpScope[];
};

export type McpTokenError = {
  ok: false;
  error: "invalid_input" | "not_found";
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
};

export type McpTokenResult<T> = { ok: true; data: T } | McpTokenError;

const createSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Poné un nombre para identificar el token.")
    .max(80, "El nombre no puede superar 80 caracteres."),
  scopes: z
    .array(z.enum(MCP_SCOPES))
    .min(1, "Elegí al menos un permiso.")
    .max(MCP_SCOPES.length)
    .refine((s) => s.includes("read"), {
      message: "El permiso de lectura es obligatorio.",
    }),
});

function normalizeScopes(raw: unknown): McpScope[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (s): s is McpScope =>
      typeof s === "string" && (MCP_SCOPES as readonly string[]).includes(s),
  );
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Crea un token MCP. El valor crudo se devuelve una única vez y nunca se
 * persiste ni se puede recuperar después.
 */
export async function createMcpToken(
  userId: string,
  input: unknown,
): Promise<
  McpTokenResult<{
    token: string;
    record: McpTokenSummary;
  }>
> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "invalid_input",
      message: parsed.error.issues[0]?.message ?? "Datos del token inválidos.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }
  const scopes = [...new Set(parsed.data.scopes)] as McpScope[];
  const token = generateMcpToken();
  const [row] = await getDb()
    .insert(mcpTokens)
    .values({
      userId,
      name: parsed.data.name,
      tokenPrefix: mcpTokenPrefix(token),
      tokenHash: hashMcpToken(token),
      scopes,
    })
    .returning({
      id: mcpTokens.id,
      name: mcpTokens.name,
      tokenPrefix: mcpTokens.tokenPrefix,
      scopes: mcpTokens.scopes,
      createdAt: mcpTokens.createdAt,
      lastUsedAt: mcpTokens.lastUsedAt,
      expiresAt: mcpTokens.expiresAt,
    });
  return {
    ok: true,
    data: {
      token,
      record: { ...row, scopes: normalizeScopes(row.scopes) },
    },
  };
}

export async function listMcpTokens(
  userId: string,
): Promise<McpTokenSummary[]> {
  const now = new Date();
  const rows = await getDb()
    .select({
      id: mcpTokens.id,
      name: mcpTokens.name,
      tokenPrefix: mcpTokens.tokenPrefix,
      scopes: mcpTokens.scopes,
      createdAt: mcpTokens.createdAt,
      lastUsedAt: mcpTokens.lastUsedAt,
      expiresAt: mcpTokens.expiresAt,
    })
    .from(mcpTokens)
    .where(
      and(
        eq(mcpTokens.userId, userId),
        isNull(mcpTokens.revokedAt),
        or(isNull(mcpTokens.expiresAt), gt(mcpTokens.expiresAt, now)),
      ),
    )
    .orderBy(desc(mcpTokens.createdAt));
  return rows.map((r) => ({ ...r, scopes: normalizeScopes(r.scopes) }));
}

export async function revokeMcpToken(
  userId: string,
  tokenId: string,
): Promise<McpTokenResult<true>> {
  if (!UUID_RE.test(tokenId)) return { ok: false, error: "not_found" };
  const [row] = await getDb()
    .update(mcpTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(mcpTokens.id, tokenId), eq(mcpTokens.userId, userId)))
    .returning({ id: mcpTokens.id });
  if (!row) return { ok: false, error: "not_found" };
  return { ok: true, data: true };
}

/**
 * Valida un PAT para el endpoint MCP. Devuelve el contexto de autorización o
 * null (token inválido/revocado/expirado). Actualiza lastUsedAt como máximo
 * una vez por minuto para no escribir en cada request.
 */
export async function authenticateMcpToken(
  rawToken: string | null | undefined,
): Promise<McpAuthContext | null> {
  if (!rawToken || !isMcpTokenFormat(rawToken)) return null;
  const now = new Date();
  const [row] = await getDb()
    .select({
      id: mcpTokens.id,
      userId: mcpTokens.userId,
      scopes: mcpTokens.scopes,
      lastUsedAt: mcpTokens.lastUsedAt,
      expiresAt: mcpTokens.expiresAt,
      revokedAt: mcpTokens.revokedAt,
    })
    .from(mcpTokens)
    .where(eq(mcpTokens.tokenHash, hashMcpToken(rawToken)))
    .limit(1);
  if (!row) return null;
  if (row.revokedAt) return null;
  if (row.expiresAt && row.expiresAt.getTime() <= now.getTime()) return null;

  const staleTouch =
    !row.lastUsedAt || row.lastUsedAt.getTime() < now.getTime() - 60_000;
  if (staleTouch) {
    await getDb()
      .update(mcpTokens)
      .set({ lastUsedAt: now })
      .where(eq(mcpTokens.id, row.id));
  }
  return {
    tokenId: row.id,
    userId: row.userId,
    scopes: normalizeScopes(row.scopes),
  };
}
