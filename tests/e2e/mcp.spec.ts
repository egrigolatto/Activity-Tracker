import { expect, test, type Page } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  createTestUser,
  deleteTestUser,
  E2E_PASSWORD,
  resetRateLimits,
  seedActivityForUser,
  seedCompletedSession,
} from "./db";

const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const usersMade: string[] = [];

test.beforeEach(async () => {
  await resetRateLimits();
});

test.afterAll(async () => {
  for (const email of usersMade) await deleteTestUser(email);
});

async function login(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(/account/, { timeout: 30_000 });
}

type JsonContentResult = {
  content?: Array<{ type: string; text?: string }>;
  structuredContent?: unknown;
  isError?: boolean;
};

function parseToolJson(result: unknown): Record<string, unknown> {
  const r = result as JsonContentResult;
  expect(r.isError ?? false).toBe(false);
  const text = r.content?.find((c) => c.type === "text")?.text;
  if (!text) throw new Error("tool result sin contenido de texto");
  return JSON.parse(text) as Record<string, unknown>;
}

async function connectMcp(token: string) {
  const transport = new StreamableHTTPClientTransport(
    new URL("http://localhost:3000/api/mcp"),
    {
      requestInit: {
        headers: { Authorization: `Bearer ${token}` },
      },
    },
  );
  const client = new Client({ name: "e2e-mcp-client", version: "1.0.0" });
  await client.connect(transport);
  return client;
}

test.describe("MCP remoto (PAT + Streamable HTTP)", () => {
  test("sin token o con token inválido responde 401", async ({ request }) => {
    const missing = await request.post("/api/mcp", {
      data: { jsonrpc: "2.0", id: 1, method: "initialize" },
    });
    expect(missing.status()).toBe(401);
    const invalid = await request.post("/api/mcp", {
      data: { jsonrpc: "2.0", id: 1, method: "initialize" },
      headers: { Authorization: "Bearer atmcp_invalido" },
    });
    expect(invalid.status()).toBe(401);
  });

  test("crear token en Mi cuenta, conectar cliente MCP, comentar una sesión y revocarlo", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const email = `e2e-mcp-ui-${stamp()}@example.test`;
    usersMade.push(email);
    const userId = await createTestUser(email);
    const activityId = await seedActivityForUser(userId, "Proyecto MCP");
    const sessionId = await seedCompletedSession(userId, activityId, {
      startedAt: new Date(Date.now() - 3_600_000).toISOString(),
      durationMin: 25,
      comment: "comentario previo",
    });
    await login(page, email);
    await page.goto("/account");

    // Token de lectura y escritura
    await page.getByLabel("Nombre del token").fill("OpenCode E2E");
    await page.getByLabel("Permisos").selectOption("write");
    await page.getByRole("button", { name: "Crear token" }).click();
    await expect(page.getByTestId("mcp-token-created")).toBeVisible();
    const token = (await page
      .getByTestId("mcp-token-value")
      .textContent())!.trim();
    expect(token.startsWith("atmcp_")).toBe(true);
    await expect(page.getByTestId("mcp-token-row")).toHaveCount(1);

    const client = await connectMcp(token);
    try {
      const tools = await client.listTools();
      const names = tools.tools.map((t) => t.name);
      expect(names).toEqual(
        expect.arrayContaining([
          "list_activities",
          "list_sessions",
          "get_open_session",
          "update_session_comment",
        ]),
      );

      const activities = parseToolJson(
        await client.callTool({ name: "list_activities", arguments: {} }),
      ) as { activities: Array<{ id: string; name: string }> };
      expect(activities.activities).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: activityId, name: "Proyecto MCP" }),
        ]),
      );

      const listed = parseToolJson(
        await client.callTool({
          name: "list_sessions",
          arguments: { activityId, limit: 5 },
        }),
      ) as { sessions: Array<{ id: string; comment: string | null }> };
      expect(listed.sessions[0]?.id).toBe(sessionId);
      expect(listed.sessions[0]?.comment).toBe("comentario previo");

      const open = parseToolJson(
        await client.callTool({ name: "get_open_session", arguments: {} }),
      );
      expect(open.openSession).toBeNull();

      const updated = parseToolJson(
        await client.callTool({
          name: "update_session_comment",
          arguments: {
            sessionId,
            comment: "Dejé el MCP funcionando y los tests en verde.",
          },
        }),
      ) as { session: { comment: string } };
      expect(updated.session.comment).toBe(
        "Dejé el MCP funcionando y los tests en verde.",
      );

      const listedAgain = parseToolJson(
        await client.callTool({
          name: "list_sessions",
          arguments: { activityId },
        }),
      ) as { sessions: Array<{ comment: string | null }> };
      expect(listedAgain.sessions[0]?.comment).toBe(
        "Dejé el MCP funcionando y los tests en verde.",
      );
    } finally {
      await client.close();
    }

    // El cambio se ve en el historial de la app
    await page.goto(`/activities/${activityId}`);
    await expect(
      page.getByText("Dejé el MCP funcionando y los tests en verde."),
    ).toBeVisible({ timeout: 30_000 });

    // Token de solo lectura: puede leer pero no comentar
    await page.goto("/account");
    await page.getByLabel("Nombre del token").fill("Solo lectura E2E");
    await page.getByLabel("Permisos").selectOption("read");
    await page.getByRole("button", { name: "Crear token" }).click();
    await expect(page.getByTestId("mcp-token-created")).toContainText(
      "Solo lectura E2E",
    );
    const readToken = (await page
      .getByTestId("mcp-token-value")
      .textContent())!.trim();
    const readClient = await connectMcp(readToken);
    try {
      parseToolJson(
        await readClient.callTool({ name: "list_activities", arguments: {} }),
      );
      const denied = (await readClient.callTool({
        name: "update_session_comment",
        arguments: { sessionId, comment: "no debería guardarse" },
      })) as JsonContentResult;
      expect(denied.isError).toBe(true);
      expect(denied.content?.[0]?.text).toContain('permiso "write"');
    } finally {
      await readClient.close();
    }

    // Revocar ambos tokens desde la UI y verificar que dejan de autenticar
    await page.goto("/account");
    const rows = page.getByTestId("mcp-token-row");
    await expect(rows).toHaveCount(2);
    await rows
      .filter({ hasText: "OpenCode E2E" })
      .getByRole("button", { name: "Revocar" })
      .click();
    await expect(rows).toHaveCount(1, { timeout: 30_000 });
    await rows.first().getByRole("button", { name: "Revocar" }).click();
    await expect(rows).toHaveCount(0, { timeout: 30_000 });
    for (const revoked of [token, readToken]) {
      const res = await page.request.post("/api/mcp", {
        data: { jsonrpc: "2.0", id: 1, method: "initialize" },
        headers: { Authorization: `Bearer ${revoked}` },
      });
      expect(res.status()).toBe(401);
    }
  });
});
