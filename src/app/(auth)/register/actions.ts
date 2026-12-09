"use server";

import { registerUser } from "@/server/user-service";

export type RegisterFieldErrors = Partial<
  Record<"name" | "email" | "password", string[]>
>;

export type RegisterState = {
  status: "idle" | "success" | "error";
  fieldErrors: RegisterFieldErrors;
};

/**
 * Server action del formulario de registro. Toda la validación real vive en
 * registerUser/zod (el cliente es UX, nunca la línea de defensa — RNF-04).
 */
export async function registerAction(
  _previous: RegisterState,
  formData: FormData,
): Promise<RegisterState> {
  const result = await registerUser({
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  });

  if (result.ok) {
    return { status: "success", fieldErrors: {} };
  }
  return { status: "error", fieldErrors: result.fieldErrors ?? {} };
}
