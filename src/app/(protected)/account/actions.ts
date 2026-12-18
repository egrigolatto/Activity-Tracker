"use server";

import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { signOut } from "@/lib/auth";
import { getCurrentUser } from "@/server/authz";
import { deleteUserAccount, updateUserName } from "@/server/user-service";

export type ProfileActionState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldError?: string;
};

export async function updateProfileAction(
  _previous: ProfileActionState,
  formData: FormData,
): Promise<ProfileActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      status: "error",
      message: "Tu sesión expiró. Volvé a iniciar sesión.",
    };
  }
  const r = await updateUserName(user.id, {
    name: String(formData.get("name") ?? ""),
  });
  if (!r.ok) {
    return {
      status: "error",
      message:
        r.error === "invalid_input"
          ? (r.fieldErrors?.name?.[0] ?? "Revisá el nombre ingresado.")
          : "No se pudo actualizar tu perfil.",
    };
  }
  revalidatePath("/account");
  return { status: "success", message: "Datos actualizados." };
}

export type DeleteAccountActionState = {
  status: "idle" | "error";
  message?: string;
};

export async function deleteAccountAction(
  _previous: DeleteAccountActionState,
  formData: FormData,
): Promise<DeleteAccountActionState> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      status: "error",
      message: "Tu sesión expiró. Volvé a iniciar sesión.",
    };
  }
  const r = await deleteUserAccount(user.id, {
    confirmEmail: String(formData.get("confirmEmail") ?? ""),
    password: String(formData.get("password") ?? ""),
  });
  if (!r.ok) {
    const message =
      r.fieldErrors?.confirmEmail?.[0] ??
      r.fieldErrors?.password?.[0] ??
      (r.error === "invalid_input"
        ? "Revisá los datos de confirmación."
        : "No se pudo eliminar la cuenta.");
    return { status: "error", message };
  }
  // La cuenta ya no existe: limpiar la cookie para no dejar un JWE huérfano.
  await signOut({ redirectTo: "/login?deleted=1" });
  return { status: "idle" };
}

/**
 * Cierre de sesión (RF-03/D-22): incrementa sessionVersion para revocar
 * también copias robadas del JWE (todas las sesiones del usuario) y luego
 * limpia la cookie. También es la salida correcta de una sesión REVOCADA:
 * navegar a /login sin limpiar la cookie rebotaría en el proxy.
 */
export async function logoutAction() {
  const user = await getCurrentUser();
  if (user) {
    await getDb()
      .update(users)
      .set({
        sessionVersion: sql`${users.sessionVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));
  }
  await signOut({ redirectTo: "/login" });
}
