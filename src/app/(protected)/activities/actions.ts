"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/authz";
import {
  changeActivityStatus,
  createActivity,
  deleteActivity,
  updateActivity,
  type ServiceError,
} from "@/server/activity-service";
import type { ActivityStatus } from "@/lib/validations/activity";

export type ActivityFormState = {
  status: "idle" | "error";
  message?: string;
  fieldErrors: Record<string, string[] | undefined>;
};

// Solo exporta funciones async: con cacheComponents un módulo "use server" no
// puede exportar objetos (ActivityFormState es type-only y se borra en build).

function errorFrom(result: ServiceError): ActivityFormState {
  return {
    status: "error",
    message: result.message,
    fieldErrors: result.fieldErrors ?? {},
  };
}

/** El usuario se revalida SIEMPRE acá (nunca confiar solo en la página). */
async function requireUserId(): Promise<string | null> {
  const user = await getCurrentUser();
  return user?.id ?? null;
}

export async function createActivityAction(
  _previous: ActivityFormState,
  formData: FormData,
): Promise<ActivityFormState> {
  const userId = await requireUserId();
  if (!userId)
    return { status: "error", message: "Sesión expirada.", fieldErrors: {} };
  const result = await createActivity(userId, {
    name: String(formData.get("name") ?? ""),
    description: String(formData.get("description") ?? ""),
    categorySlug: String(formData.get("categorySlug") ?? ""),
  });
  if (!result.ok) return errorFrom(result);
  revalidatePath("/activities");
  redirect("/activities");
}

export async function updateActivityAction(
  _previous: ActivityFormState,
  formData: FormData,
): Promise<ActivityFormState> {
  const userId = await requireUserId();
  if (!userId)
    return { status: "error", message: "Sesión expirada.", fieldErrors: {} };
  const id = String(formData.get("id") ?? "");
  const descriptionRaw = formData.get("description");
  const result = await updateActivity(userId, id, {
    name: String(formData.get("name") ?? ""),
    description: descriptionRaw === null ? undefined : String(descriptionRaw),
    categorySlug: String(formData.get("categorySlug") ?? "") || undefined,
  });
  if (!result.ok) return errorFrom(result);
  revalidatePath("/activities");
  redirect("/activities");
}

/**
 * Botones de estado desde la tarjeta (form action con bind).
 * Redirige a /activities para forzar re-render tras mutar desde el stream PPR.
 */
export async function changeStatusAction(
  id: string,
  to: ActivityStatus,
): Promise<void> {
  const userId = await requireUserId();
  if (!userId) redirect("/login");
  const result = await changeActivityStatus(userId, id, to);
  // Un recurso ajeno/inexistente o una transición desactualizada no es una
  // sesión expirada: nunca redirigir a /login desde una acción autenticada.
  if (!result.ok) {
    revalidatePath("/activities");
    redirect("/activities");
  }
  revalidatePath("/activities");
  redirect("/activities");
}

export async function deleteActivityAction(formData: FormData): Promise<void> {
  const userId = await requireUserId();
  if (!userId) redirect("/login");
  const id = String(formData.get("id") ?? "");
  await deleteActivity(userId, id);
  revalidatePath("/activities");
  redirect("/activities");
}
