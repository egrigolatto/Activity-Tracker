"use server";

import { signOut } from "@/lib/auth";

/**
 * Cierre de sesión (RF-03): invalida el JWE y vuelve a /login. También es la
 * salida correcta de una sesión REVOCADA (D-22): navegar a /login sin limpiar
 * la cookie rebotaría en el proxy (token revocado pero bien formado → loop);
 * signOut primero elimina la cookie y recién ahí /login es alcanzable.
 */
export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
