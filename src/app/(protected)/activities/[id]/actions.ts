"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/server/authz";
import {
  deleteSession,
  updateSessionComment,
  type SessionError,
} from "@/server/session-service";

// Mutaciones del historial (T6.2, RF-31/RF-32/D-14). El userId sale SIEMPRE
// del DAL (RNF-02): sesión ajena → not_found (la UI lo trata como inexistente).
// No se almacena ningún derivado: revalidar + recalcular en consulta alcanza.

export type SessionMutationOutcome =
  { ok: true } | { ok: false; error: string; message: string };

function fail(r: SessionError): SessionMutationOutcome {
  switch (r.error) {
    case "not_found":
      return {
        ok: false,
        error: r.error,
        message: "La sesión ya no existe.",
      };
    case "invalid_state":
      return {
        ok: false,
        error: r.error,
        message: "Solo se pueden modificar sesiones registradas.",
      };
    default:
      return {
        ok: false,
        error: r.error,
        message: r.message ?? "No se pudo guardar el cambio.",
      };
  }
}

function revalidateAffected(activityId: string) {
  revalidatePath(`/activities/${activityId}`);
  revalidatePath("/activities");
  revalidatePath("/dashboard");
}

export async function updateSessionCommentAction(input: {
  activityId: string;
  sessionId: string;
  comment: string;
}): Promise<SessionMutationOutcome> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      error: "unauthenticated",
      message: "Tu sesión expiró. Volvé a iniciar sesión.",
    };
  }
  const r = await updateSessionComment(user.id, input.sessionId, input.comment);
  if (!r.ok) return fail(r);
  revalidateAffected(input.activityId);
  return { ok: true };
}

export async function deleteSessionAction(input: {
  activityId: string;
  sessionId: string;
}): Promise<SessionMutationOutcome> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      error: "unauthenticated",
      message: "Tu sesión expiró. Volvé a iniciar sesión.",
    };
  }
  const r = await deleteSession(user.id, input.sessionId);
  if (!r.ok) return fail(r);
  revalidateAffected(input.activityId);
  return { ok: true };
}
