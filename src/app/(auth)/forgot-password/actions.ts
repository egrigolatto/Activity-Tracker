"use server";

import { headers } from "next/headers";
import { clientIpFromForwardedFor } from "@/lib/ip";
import { loginSchema } from "@/lib/validations/auth";
import { requestPasswordReset } from "@/server/password-reset";
import { consumeRateLimit } from "@/server/rate-limit";

export type ForgotState = {
  status: "idle" | "sent" | "error";
  message?: string;
};

/**
 * RF-04: pide link de recuperación. Respuesta SIEMPRE genérica (no revela si
 * el email existe); límite "reset" por email+IP (D-29).
 */
export async function forgotPasswordAction(
  _previous: ForgotState,
  formData: FormData,
): Promise<ForgotState> {
  const parsed = loginSchema.shape.email.safeParse(
    String(formData.get("email") ?? ""),
  );
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Ingresá un email válido.",
    };
  }
  const email = parsed.data;

  const ip = clientIpFromForwardedFor((await headers()).get("x-forwarded-for"));
  const rl = await consumeRateLimit("reset", `${ip}|${email}`);
  if (!rl.ok) {
    return {
      status: "error",
      message: `Demasiados pedidos. Probá de nuevo en ${Math.ceil(rl.retryAfterSec / 60)} min.`,
    };
  }

  try {
    await requestPasswordReset(email, (await headers()).get("origin"));
  } catch {
    // La caída de Resend no debe revelar si el email existe; el usuario
    // reintenta y el servidor loguea el detalle.
  }
  return {
    status: "sent",
    message:
      "Si ese email está registrado, recibiste instrucciones para restablecer la contraseña.",
  };
}
