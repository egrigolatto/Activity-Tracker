import { z } from "zod";

// Política mínima de contraseña (RF-01 "fortaleza mínima") — Propuesto, a
// calibrar con uso real: ≥10 caracteres, con letras y dígitos; ≤128 (bound
// defensivo de entrada). SinComposition de complejidad obligatoria: sigue NIST 800-63B
// (largura > patrones).
const passwordPolicy = z
  .string()
  .min(10, "La contraseña necesita al menos 10 caracteres.")
  .max(128, "La contraseña no puede superar 128 caracteres.")
  .regex(/[A-Za-z]/, "La contraseña debe incluir al menos una letra.")
  .regex(/[0-9]/, "La contraseña debe incluir al menos un número.");

const emailPolicy = z
  .string()
  .trim()
  .min(1, "El email es obligatorio.")
  .max(255, "El email es demasiado largo.")
  .email("Ingresá un email válido.")
  .transform((v) => v.toLowerCase());

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .max(80, "El nombre no puede superar 80 caracteres.")
    .transform((v) => (v === "" ? undefined : v))
    .optional(),
  email: emailPolicy,
  password: passwordPolicy,
});

export const loginSchema = z.object({
  // Sin política de fortaleza aquí: solo campos no vacíos (la política vive
  // en registerSchema; cuentas antiguas/Google no deben revalidar formato).
  email: z
    .string()
    .trim()
    .min(1, "Ingresá tu email.")
    .max(255, "El email es demasiado largo.")
    .email("Ingresá un email válido."),
  password: z
    .string()
    .min(1, "Ingresá tu contraseña.")
    .max(128, "La contraseña no puede superar 128 caracteres."),
});

//RF-04: nueva contraseña al completar el link de reset (misma política).
export const resetSchema = z.object({
  token: z.string().min(1, "Falta el token de recuperación."),
  password: passwordPolicy,
});

// Edición de datos personales (T7.7): solo el nombre visible. Vacío limpia el
// nombre (null); el email es el identificador de cuenta y queda read-only.
export const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .max(80, "El nombre no puede superar 80 caracteres.")
    .transform((v) => (v === "" ? null : v)),
});

// Eliminación de cuenta (T7.7): confirmación explícita por email; si la cuenta
// tiene contraseña local, también se exige la contraseña actual.
export const deleteAccountSchema = z.object({
  confirmEmail: z
    .string()
    .trim()
    .min(1, "Escribí tu email para confirmar.")
    .max(255, "El email es demasiado largo."),
  password: z
    .string()
    .max(128, "La contraseña no puede superar 128 caracteres.")
    .default(""),
});

export type RegisterInput = z.input<typeof registerSchema>;
export type RegisterData = z.output<typeof registerSchema>;
export type ProfileData = z.output<typeof profileSchema>;
export type DeleteAccountData = z.output<typeof deleteAccountSchema>;
