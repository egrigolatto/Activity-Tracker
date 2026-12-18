import "server-only";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getActivity, listActivities } from "@/server/activity-service";
import { getActivityDetail } from "@/server/activity-history";
import { getOpenSession, updateSessionComment } from "@/server/session-service";
import { consumeRateLimit } from "@/server/rate-limit";
import type { McpAuthContext } from "@/server/mcp-token-service";
import type { McpScope } from "@/lib/mcp-token";

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const WRITE_COMMENT = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

function jsonResult(value: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(value, null, 2),
      },
    ],
  };
}

function errorResult(message: string) {
  return {
    isError: true,
    content: [{ type: "text" as const, text: message }],
  };
}

function denyScope(scope: McpScope) {
  return errorResult(
    `El token MCP no tiene el permiso "${scope}" necesario para esta operación.`,
  );
}

export function buildMcpServer(auth: McpAuthContext): McpServer {
  const server = new McpServer(
    { name: "activity-tracker", version: "1.0.0" },
    {
      instructions:
        "Servidor MCP de Activity Tracker. Usá list_activities para ubicar una actividad, list_sessions para ver sus sesiones completadas y update_session_comment para guardar o actualizar el comentario de una sesión completada. get_open_session permite ver si hay una corrida abierta o interrumpida.",
    },
  );
  const hasScope = (scope: McpScope) => auth.scopes.includes(scope);

  server.registerTool(
    "list_activities",
    {
      title: "Listar actividades",
      description:
        "Lista las actividades del usuario autenticado (id, nombre, estado, categoría y fecha de creación).",
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => {
      if (!hasScope("read")) return denyScope("read");
      const items = await listActivities(auth.userId);
      return jsonResult({
        activities: items.map((a) => ({
          id: a.id,
          name: a.name,
          status: a.status,
          categorySlug: a.categorySlug,
          categoryName: a.categoryName,
          createdAt: a.createdAt.toISOString(),
          sessionCount: a.sessionCount,
        })),
      });
    },
  );

  server.registerTool(
    "list_sessions",
    {
      title: "Listar sesiones completadas",
      description:
        "Lista las sesiones completadas más recientes de una actividad, con id, fechas, duración total, cantidad de tramos y comentario. Solo incluye sesiones completadas (no abiertas ni interrumpidas).",
      inputSchema: {
        activityId: z
          .string()
          .uuid()
          .describe("UUID de la actividad (usar list_activities)"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(20)
          .default(10)
          .describe("Cantidad máxima de sesiones a devolver (1–20)"),
      },
      annotations: READ_ONLY,
    },
    async ({ activityId, limit }) => {
      if (!hasScope("read")) return denyScope("read");
      const detail = await getActivityDetail(auth.userId, activityId);
      if (!detail) return errorResult("Actividad no encontrada.");
      return jsonResult({
        activity: { id: detail.id, name: detail.name },
        sessions: detail.history.slice(0, limit).map((s) => ({
          id: s.id,
          mode: s.mode,
          startedAt: s.startedAt.toISOString(),
          endedAt: s.endedAt?.toISOString() ?? null,
          totalMs: s.totalMs,
          intervalCount: s.intervalCount,
          comment: s.comment,
        })),
      });
    },
  );

  server.registerTool(
    "get_open_session",
    {
      title: "Ver sesión abierta",
      description:
        "Devuelve la sesión abierta del usuario (running o interrupted) si existe, con actividad, modo, estado, comienzo, tiempo efectivo y comentario actual. Devuelve null si no hay ninguna.",
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => {
      if (!hasScope("read")) return denyScope("read");
      const session = await getOpenSession(auth.userId);
      if (!session) return jsonResult({ openSession: null });
      const activity = await getActivity(auth.userId, session.activityId);
      return jsonResult({
        openSession: {
          id: session.id,
          activityId: session.activityId,
          activityName: activity?.name ?? null,
          mode: session.mode,
          status: session.status,
          startedAt: session.startedAt.toISOString(),
          totalMs: session.totalMs,
          comment: session.comment,
          phase: session.timerState?.phase ?? null,
          cycle: session.timerState?.cycle ?? null,
          paused: session.timerState?.paused ?? null,
        },
      });
    },
  );

  server.registerTool(
    "update_session_comment",
    {
      title: "Guardar comentario de sesión",
      description:
        "Actualiza el comentario de una sesión completada del usuario autenticado (máximo 2000 caracteres; vacío lo borra). Usar list_sessions para obtener el sessionId de la última sesión.",
      inputSchema: {
        sessionId: z.string().uuid().describe("UUID de una sesión completada"),
        comment: z
          .string()
          .max(2000)
          .describe(
            "Comentario de hasta 2000 caracteres: dónde quedaste y próximos pasos. Vacío borra el comentario.",
          ),
      },
      annotations: WRITE_COMMENT,
    },
    async ({ sessionId, comment }) => {
      if (!hasScope("write")) return denyScope("write");
      const rl = await consumeRateLimit("mcp_write", auth.tokenId);
      if (!rl.ok) {
        return errorResult(
          `Demasiadas escrituras seguidas. Probá de nuevo en ${Math.ceil(rl.retryAfterSec / 60)} min.`,
        );
      }
      const r = await updateSessionComment(auth.userId, sessionId, comment);
      if (!r.ok) {
        if (r.error === "not_found")
          return errorResult("Sesión no encontrada.");
        if (r.error === "invalid_state") {
          return errorResult(
            "Solo se puede comentar una sesión completada. Si la sesión sigue abierta, finalizala primero en Activity Tracker.",
          );
        }
        return errorResult(r.message ?? "Comentario inválido.");
      }
      return jsonResult({
        session: {
          id: r.data.id,
          activityId: r.data.activityId,
          status: r.data.status,
          comment: r.data.comment,
          totalMs: r.data.totalMs,
        },
      });
    },
  );

  return server;
}
