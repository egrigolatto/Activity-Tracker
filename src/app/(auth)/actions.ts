"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/lib/auth";

/**
 * RF-33/D-24: inicio/registro con Google. En OAuth el callback de Auth.js
 * recibe al usuario de vuelta y crea/enlaza la cuenta (email_verified
 * garantizado por el guard de auth.ts). Cancelaciones o rechazos del
 * proveedor vuelven a /login con un aviso genérico.
 */
export async function googleSignInAction() {
  try {
    await signIn("google", { redirectTo: "/account" });
  } catch (error) {
    if (error instanceof AuthError) redirect("/login?error=google");
    throw error; // NEXT_REDIRECT (éxito) viaja al router; lo otro → 500
  }
}
