"use server";

import { headers } from "next/headers";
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

  // D-29: el límite de reset es por email (normalizado), no por IP+email.
  const rl = await consumeRateLimit("reset", email);
  if (!rl.ok) {
    return {
      status: "error",
      message: `Demasiados pedidos. Probá de nuevo en ${Math.ceil(rl.retryAfterSec / 60)} min.`,
    };
  }

  try {
    await requestPasswordReset(email, (await headers()).get("origin"));
  } catch (err) {
    // La caída de Resend no debe revelar si el email existe; el usuario
    // reintenta y el servidor registra el detalle (sin token ni HTML).
    console.error(
      "[forgot-password] fallo al procesar pedido:",
      err instanceof Error ? err.message : err,
    );
  }
  return {
    status: "sent",
    message:
      "Si ese email está registrado, recibiste instrucciones para restablecer la contraseña.",
  };
}
