import { describe, expect, it } from "vitest";
import {
  bearerTokenFromHeader,
  generateMcpToken,
  hashMcpToken,
  isMcpTokenFormat,
  MCP_TOKEN_PREFIX,
  mcpTokenPrefix,
} from "@/lib/mcp-token";

describe("mcp-token helpers (PAT)", () => {
  it("genera tokens únicos con prefijo y formato válido", () => {
    const a = generateMcpToken();
    const b = generateMcpToken();
    expect(a.startsWith(MCP_TOKEN_PREFIX)).toBe(true);
    expect(a).not.toBe(b);
    expect(isMcpTokenFormat(a)).toBe(true);
    expect(isMcpTokenFormat(b)).toBe(true);
  });

  it("hashea con SHA-256 hex determinístico y el prefijo no expone el token completo", () => {
    const token = generateMcpToken();
    const hash = hashMcpToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(hashMcpToken(token));
    expect(hash).not.toContain(token);
    const prefix = mcpTokenPrefix(token);
    expect(prefix.startsWith("atmcp_")).toBe(true);
    expect(prefix.length).toBeLessThan(token.length);
    expect(prefix).not.toContain(token);
  });

  it("rechaza formatos inválidos", () => {
    expect(isMcpTokenFormat("")).toBe(false);
    expect(isMcpTokenFormat("atmcp_corto")).toBe(false);
    expect(isMcpTokenFormat(`otro_${"a".repeat(50)}`)).toBe(false);
    expect(isMcpTokenFormat(`${MCP_TOKEN_PREFIX}${"a".repeat(42)}`)).toBe(true);
  });

  it("extrae Bearer del header de Authorization sin distinguir mayúsculas", () => {
    expect(bearerTokenFromHeader("Bearer abc123")).toBe("abc123");
    expect(bearerTokenFromHeader("bearer   abc123  ")).toBe("abc123");
    expect(bearerTokenFromHeader("Basic abc123")).toBeNull();
    expect(bearerTokenFromHeader("Bearer   ")).toBeNull();
    expect(bearerTokenFromHeader(null)).toBeNull();
    expect(bearerTokenFromHeader(undefined)).toBeNull();
    expect(bearerTokenFromHeader("")).toBeNull();
  });
});
