import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { hashPassword } from "@/lib/password";
import { registerSchema, type RegisterData } from "@/lib/validations/auth";

export type RegisterResult =
  | { ok: true; userId: string }
  | {
      ok: false;
      error: "invalid_input" | "email_taken";
      fieldErrors?: Partial<Record<keyof RegisterData, string[]>>;
    };

/** ¿error de constraint de unique de Postgres a lo largo de la cadena de causes? */
function isUniqueViolation(e: unknown): boolean {
  let cur: unknown = e;
  while (cur instanceof Error || (cur !== null && typeof cur === "object")) {
    const code = (cur as { code?: string }).code;
    if (code === "23505") return true;
    if (/duplicate key/i.test((cur as Error).message ?? "")) return true;
    cur = (cur as { cause?: unknown }).cause;
  }
  return false;
}

/**
 * Alta de usuario con email único (RF-01). La unicidad la resuelve el índice
 * de BD (fuente de verdad), no un SELECT previo: sin TOCTOU.
 * Nota de seguridad: devolver "email ya registrado" habilita enumeración de
 * cuentas; se acepta en el MVP a cambio de UX clara y se mitiga con rate
 * limiting (RNF-03, T2.5).
 */
export async function registerUser(input: unknown): Promise<RegisterResult> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "invalid_input",
      fieldErrors: parsed.error.flatten().fieldErrors as Partial<
        Record<keyof RegisterData, string[]>
      >,
    };
  }
  const { email, password, name } = parsed.data;
  const passwordHash = await hashPassword(password);
  try {
    const [row] = await getDb()
      .insert(users)
      .values({ email, passwordHash, name: name ?? null })
      .returning({ id: users.id });
    return { ok: true, userId: row.id };
  } catch (e) {
    if (isUniqueViolation(e)) {
      return {
        ok: false,
        error: "email_taken",
        fieldErrors: { email: ["Ese email ya está registrado."] },
      };
    }
    throw e;
  }
}

/** Búsqueda por email normalizado — la usa T2.2 (login). */
export async function findUserByEmail(email: string) {
  const [user] = await getDb()
    .select()
    .from(users)
    .where(eq(users.email, email.trim().toLowerCase()))
    .limit(1);
  return user ?? null;
}
