"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/server/authz";
import { createMcpToken, revokeMcpToken } from "@/server/mcp-token-service";
import type { McpScope } from "@/lib/mcp-token";

export type McpTokenActionState = {
  status: "idle" | "error" | "created";
  message?: string;
  created?: {
    name: string;
    token: string;
    tokenPrefix: string;
    scopes: McpScope[];
  };
};

export async function createMcpTokenAction(
  _previous: McpTokenActionState,
  formData: FormData,
): Promise<McpTokenActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      status: "error",
      message: "Tu sesión expiró. Volvé a iniciar sesión.",
    };
  }
  const name = String(formData.get("name") ?? "");
  const scopeChoice = String(formData.get("scope") ?? "read");
  const scopes: McpScope[] =
    scopeChoice === "write" ? ["read", "write"] : ["read"];
  const r = await createMcpToken(user.id, { name, scopes });
  if (!r.ok) {
    return {
      status: "error",
      message: r.message ?? "No se pudo crear el token.",
    };
  }
  revalidatePath("/account");
  return {
    status: "created",
    created: {
      name: r.data.record.name,
      token: r.data.token,
      tokenPrefix: r.data.record.tokenPrefix,
      scopes: r.data.record.scopes,
    },
  };
}

export async function revokeMcpTokenAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const id = String(formData.get("id") ?? "");
  await revokeMcpToken(user.id, id);
  revalidatePath("/account");
}
