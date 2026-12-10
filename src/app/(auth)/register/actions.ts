"use server";

import { headers } from "next/headers";
import { registerUser } from "@/server/user-service";
import { consumeRateLimit } from "@/server/rate-limit";
import { clientIpFromForwardedFor } from "@/lib/ip";

export type RegisterFieldErrors = Partial<
  Record<"name" | "email" | "password", string[]>
>;

export type RegisterState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors: RegisterFieldErrors;
  /** Preserva lo tipeado entre intentos (el form se re-renderiza vacío). */
  email?: string;
};

/**
 * Server action del formulario de registro. Toda la validación real vive en
 * registerUser/zod (el cliente es UX, nunca la línea de defensa — RNF-04).
 */
export async function registerAction(
  _previous: RegisterState,
  formData: FormData,
): Promise<RegisterState> {
  const typedEmail = String(formData.get("email") ?? "");
  // RNF-03/D-29: antes de tocar zod/argon2/BD, límite por IP.
  const ip = clientIpFromForwardedFor((await headers()).get("x-forwarded-for"));
  const rl = await consumeRateLimit("register", ip);
  if (!rl.ok) {
    return {
      status: "error",
      message: `Demasiados intentos. Probá de nuevo en ${Math.ceil(rl.retryAfterSec / 60)} min.`,
      fieldErrors: {},
      email: typedEmail,
    };
  }

  const result = await registerUser({
    name: String(formData.get("name") ?? ""),
    email: typedEmail,
    password: String(formData.get("password") ?? ""),
  });

  if (result.ok) {
    return { status: "success", fieldErrors: {} };
  }
  return {
    status: "error",
    fieldErrors: result.fieldErrors ?? {},
    email: typedEmail,
  };
}
