"use server";

import { headers } from "next/headers";
import { AuthError } from "next-auth";
import { signIn } from "@/lib/auth";
import { loginSchema } from "@/lib/validations/auth";
import { consumeRateLimit } from "@/server/rate-limit";
import { clientIpFromForwardedFor } from "@/lib/ip";

export type LoginState = {
  status: "idle" | "error";
  message?: string;
  /** Preserva lo tipeado entre intentos (el form se re-renderiza vacío). */
  email?: string;
};

/**
 * Login con Auth.js Credentials (RF-02). signIn() lanza:
 * - NEXT_REDIRECT (digest) → éxito con redirectTo: se propaga al router.
 * - AuthError/CredentialsSignin → credenciales inválidas (mensaje genérico:
 *   no revelamos si el email existe).
 */
export async function loginAction(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const typedEmail = String(formData.get("email") ?? "");
  // RNF-03/D-29: límite por IP antes de cualquier trabajo (argon2 es caro y
  // es justo negarlo temprano bajo bombardeo).
  const ip = clientIpFromForwardedFor((await headers()).get("x-forwarded-for"));
  const rl = await consumeRateLimit("login", ip);
  if (!rl.ok) {
    return {
      status: "error",
      message: `Demasiados intentos. Probá de nuevo en ${Math.ceil(rl.retryAfterSec / 60)} min.`,
      email: typedEmail,
    };
  }

  const parsed = loginSchema.safeParse({
    email: typedEmail,
    password: String(formData.get("password") ?? ""),
  });
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      status: "error",
      message: first?.message ?? "Revisá los datos.",
      email: typedEmail,
    };
  }

  // Segunda barrera por cuenta: evita fuerza bruta distribuida desde muchas IPs.
  const accountLimit = await consumeRateLimit(
    "login",
    `account:${parsed.data.email}`,
  );
  if (!accountLimit.ok) {
    return {
      status: "error",
      message: `Demasiados intentos. Probá de nuevo en ${Math.ceil(accountLimit.retryAfterSec / 60)} min.`,
      email: typedEmail,
    };
  }

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: "/account",
    });
  } catch (error) {
    // AuthError (p. ej. CredentialsSignin) = credenciales inválidas.
    if (error instanceof AuthError) {
      return {
        status: "error",
        message: "Email o contraseña incorrectos.",
        email: typedEmail,
      };
    }
    // Cualquier otra cosa —incluido el NEXT_REDIRECT que signIn lanza al tener
    // éxito— se re-lanza: el router procesa el redirect; lo inesperado → 500.
    throw error;
  }
  return { status: "idle" };
}
