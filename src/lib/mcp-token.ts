import { createHash, randomBytes } from "node:crypto";

// Credenciales de acceso para clientes MCP (PAT). El token crudo solo se
// muestra al crearlo; en BD se guarda únicamente su SHA-256.
export const MCP_TOKEN_PREFIX = "atmcp_";
export const MCP_SCOPES = ["read", "write"] as const;
export type McpScope = (typeof MCP_SCOPES)[number];

export function generateMcpToken(): string {
  return `${MCP_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
}

export function hashMcpToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function mcpTokenPrefix(token: string): string {
  return `${token.slice(0, MCP_TOKEN_PREFIX.length + 8)}…`;
}

export function isMcpTokenFormat(token: string): boolean {
  return /^atmcp_[A-Za-z0-9_-]{40,}$/.test(token);
}

/** Extrae el token de un header Authorization: Bearer <token>. */
export function bearerTokenFromHeader(
  value: string | null | undefined,
): string | null {
  if (!value) return null;
  const match = /^Bearer\s+(.+)$/i.exec(value.trim());
  const token = match?.[1]?.trim();
  return token && token.length > 0 ? token : null;
}
