"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { clientIpFromForwardedFor } from "@/lib/ip";
import { resetSchema } from "@/lib/validations/auth";
import { consumeRateLimit } from "@/server/rate-limit";
import { completePasswordReset } from "@/server/password-reset";

export type ResetState = { status: "idle" | "error"; message?: string };

/** RF-04: consumo del link. Éxito → redirect de acción (307 real). */
export async function resetPasswordAction(
  _previous: ResetState,
  formData: FormData,
): Promise<ResetState> {
  const parsed = resetSchema.safeParse({
    token: String(formData.get("token") ?? ""),
    password: String(formData.get("password") ?? ""),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message:
        parsed.error.issues[0]?.message ?? "Revisá los datos ingresados.",
    };
  }

  const ip = clientIpFromForwardedFor((await headers()).get("x-forwarded-for"));
  const rl = await consumeRateLimit("reset", `${ip}|submit`);
  if (!rl.ok) {
    return {
      status: "error",
      message: `Demasiados intentos. Probá de nuevo en ${Math.ceil(rl.retryAfterSec / 60)} min.`,
    };
  }

  const result = await completePasswordReset(
    parsed.data.token,
    parsed.data.password,
  );
  if (!result.ok) {
    return {
      status: "error",
      message: "El enlace no es válido o venció. Pedí uno nuevo.",
    };
  }
  redirect("/login?reset=ok");
}
