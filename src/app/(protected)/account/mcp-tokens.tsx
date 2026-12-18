"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  createMcpTokenAction,
  revokeMcpTokenAction,
  type McpTokenActionState,
} from "./mcp-actions";
import type { McpScope } from "@/lib/mcp-token";

export type McpTokenDto = {
  id: string;
  name: string;
  tokenPrefix: string;
  scopes: McpScope[];
  createdAt: string;
  lastUsedAt: string | null;
};

const INITIAL: McpTokenActionState = { status: "idle" };

function CreateTokenButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-full bg-black px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
    >
      {pending ? "Generando…" : "Crear token"}
    </button>
  );
}

function RevokeTokenButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-full border border-red-600/30 px-3 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-60 dark:border-red-400/30 dark:text-red-300 dark:hover:bg-red-950/40"
    >
      {pending ? "Revocando…" : "Revocar"}
    </button>
  );
}

function scopeLabel(scopes: McpScope[]): string {
  return scopes.includes("write") ? "Lectura y escritura" : "Solo lectura";
}

export function McpTokens({ tokens }: { tokens: McpTokenDto[] }) {
  const [state, formAction] = useActionState(createMcpTokenAction, INITIAL);

  return (
    <section
      aria-labelledby="mcp-heading"
      className="space-y-4 border-t border-black/[0.07] pt-5 dark:border-white/10"
    >
      <div>
        <h2 id="mcp-heading" className="text-base font-semibold">
          Acceso MCP
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
          Tokens personales para conectar clientes MCP (como OpenCode) al
          endpoint <code className="font-mono">/api/mcp</code> con el header{" "}
          <code className="font-mono">Authorization: Bearer &lt;token&gt;</code>
          . El token se muestra una sola vez; guardalo en un lugar seguro.
        </p>
      </div>

      {state.status === "created" && state.created && (
        <div
          data-testid="mcp-token-created"
          className="space-y-2 rounded-xl border border-green-600/30 bg-green-50 p-3 text-sm text-green-900 dark:border-green-400/30 dark:bg-green-950/40 dark:text-green-100"
        >
          <p className="font-medium">
            Token «{state.created.name}» creado. Copialo ahora: no se vuelve a
            mostrar.
          </p>
          <code
            data-testid="mcp-token-value"
            className="block select-all break-all rounded-md bg-white/70 px-2 py-1.5 font-mono text-xs text-black dark:bg-black/40 dark:text-zinc-100"
          >
            {state.created.token}
          </code>
        </div>
      )}

      <form action={formAction} className="space-y-3">
        <div className="space-y-1">
          <label
            htmlFor="mcp-token-name"
            className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
          >
            Nombre del token
          </label>
          <input
            id="mcp-token-name"
            name="name"
            required
            maxLength={80}
            placeholder="OpenCode — mi proyecto"
            className="w-full rounded-md border border-black/15 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-black"
          />
        </div>
        <div className="space-y-1">
          <label
            htmlFor="mcp-token-scope"
            className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
          >
            Permisos
          </label>
          <select
            id="mcp-token-scope"
            name="scope"
            defaultValue="read"
            className="w-full rounded-md border border-black/15 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-black"
          >
            <option value="read">
              Solo lectura (consultar actividades y sesiones)
            </option>
            <option value="write">
              Lectura y escritura (también comentar sesiones)
            </option>
          </select>
        </div>
        {state.status === "error" && state.message && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {state.message}
          </p>
        )}
        <CreateTokenButton />
      </form>

      <div className="space-y-2">
        <h3 className="text-xs font-medium uppercase tracking-wide text-zinc-500">
          Tokens activos
        </h3>
        {tokens.length === 0 ? (
          <p className="text-xs text-zinc-500">
            Todavía no creaste ningún token MCP.
          </p>
        ) : (
          <ul className="space-y-2" data-testid="mcp-token-list">
            {tokens.map((token) => (
              <li
                key={token.id}
                data-testid="mcp-token-row"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/[0.07] bg-zinc-50/70 px-3 py-2 text-xs dark:border-white/[0.08] dark:bg-white/[0.03]"
              >
                <div className="min-w-0">
                  <p className="font-medium">{token.name}</p>
                  <p className="font-mono text-zinc-500">
                    {token.tokenPrefix} · {scopeLabel(token.scopes)} · creado{" "}
                    {token.createdAt.slice(0, 10)}
                  </p>
                </div>
                <form action={revokeMcpTokenAction}>
                  <input type="hidden" name="id" value={token.id} />
                  <RevokeTokenButton />
                </form>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
