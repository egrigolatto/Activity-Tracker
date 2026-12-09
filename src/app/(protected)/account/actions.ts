"use server";

import { signOut } from "@/lib/auth";

/** Cierre de sesión (RF-03): invalida el JWE y vuelve a /login. */
export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
