import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { buildMcpServer } from "@/server/mcp-server";
import { authenticateMcpToken } from "@/server/mcp-token-service";
import { bearerTokenFromHeader } from "@/lib/mcp-token";

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
} as const;

function jsonError(status: number, message: string) {
  return new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      error: { code: -32001, message },
      id: null,
    }),
    { status, headers: HEADERS },
  );
}

function unauthorized() {
  return new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      error: { code: -32001, message: "Token MCP requerido o inválido." },
      id: null,
    }),
    {
      status: 401,
      headers: {
        ...HEADERS,
        "WWW-Authenticate": 'Bearer realm="activity-tracker-mcp"',
      },
    },
  );
}

function isAllowedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const allowed = new Set<string>();
  try {
    allowed.add(new URL(request.url).origin);
  } catch {
    /* url inválida */
  }
  try {
    if (process.env.AUTH_URL) allowed.add(new URL(process.env.AUTH_URL).origin);
  } catch {
    /* AUTH_URL inválida */
  }
  return allowed.has(origin);
}

async function handle(request: Request): Promise<Response> {
  if (!isAllowedOrigin(request)) {
    return jsonError(403, "Origen no permitido.");
  }
  const token = bearerTokenFromHeader(request.headers.get("authorization"));
  const auth = await authenticateMcpToken(token);
  if (!auth) return unauthorized();

  try {
    const server = buildMcpServer(auth);
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    await server.connect(transport);
    return await transport.handleRequest(request);
  } catch (err) {
    console.error(
      "[mcp] error procesando request:",
      err instanceof Error ? err.message : err,
    );
    return jsonError(500, "Error interno del servidor MCP.");
  }
}

export async function POST(request: Request) {
  return handle(request);
}

export async function GET(request: Request) {
  return handle(request);
}

export async function DELETE(request: Request) {
  return handle(request);
}
