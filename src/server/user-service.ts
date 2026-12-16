import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { accounts, users } from "@/db/schema";
import { hashPassword, verifyPassword } from "@/lib/password";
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

// Hash argon2id válido pero huérfano (no corresponde a ninguna cuenta): se
// verifica cuando el email no existe para igualar el coste temporal entre
// "usuario no encontrado" y "password incorrecta" y cerrar el timing-channel
// de enumeración. Nunca devuelve true.
const TIMING_SAFE_DUMMY_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$Pu7omU/AxSIEHC2mDyoZPw$/F+nunXqVvk+wMPHc43d2PJkCi/b0XoF3UpDZwUe7p0";

/**
 * Verificación de credenciales (login con password). Devuelve el usuario o
 * null. Nunca lanza por credenciales inválidas: eso es un no-match, no error.
 * Sí propaga errores de BD (caída ≠ credenciales malas).
 * Coste temporal igualado entre email inexistente y password erróneo (ver
 * TIMING_SAFE_DUMMY_HASH) para evitar enumeración por timing. Rate limiting: T2.5.
 */
export async function verifyCredentials(
  email: string,
  password: string,
): Promise<{
  id: string;
  email: string;
  name: string | null;
  sessionVersion: number;
} | null> {
  const user = await findUserByEmail(email);
  if (!user || !user.passwordHash) {
    // Gasto equivalente de verificación para no revelar por timing si el email
    // no existe o es una cuenta solo-Google (password_hash NULL).
    await verifyPassword(TIMING_SAFE_DUMMY_HASH, password);
    return null;
  }
  const ok = await verifyPassword(user.passwordHash, password);
  if (!ok) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    sessionVersion: user.sessionVersion,
  };
}

/**
 * Política anti pre-hijacking (D-24): una cuenta local con contraseña y email
 * sin verificar no se vincula automáticamente desde Google. Se permite si:
 * - no existe usuario con ese email (primer ingreso Google),
 * - el usuario ya tiene emailVerified (verificación futura),
 * - es una cuenta solo-Google,
 * - o ya existía un vínculo Google previo (compatibilidad).
 */
export async function isGoogleLinkAllowed(email: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  const [user] = await getDb()
    .select({
      id: users.id,
      passwordHash: users.passwordHash,
      emailVerified: users.emailVerified,
    })
    .from(users)
    .where(eq(users.email, normalized))
    .limit(1);
  if (!user) return true;
  if (user.emailVerified) return true;
  if (!user.passwordHash) return true;
  const [link] = await getDb()
    .select({ userId: accounts.userId })
    .from(accounts)
    .where(and(eq(accounts.userId, user.id), eq(accounts.provider, "google")))
    .limit(1);
  return Boolean(link);
}

/**
 * Revocación (D-22): una sesión JWE es válida solo si su `sessionVersion`
 * coincide con la actual del usuario en BD. Cambiar la contraseña o cerrar
 * sesión forzada incrementa `users.session_version` e invalida tokens viejos.
 * Pura y testeable por separado del I/O.
 */
export function isSessionVersionValid(
  user: { sessionVersion: number },
  tokenSessionVersion: number | undefined,
): boolean {
  return (
    typeof tokenSessionVersion === "number" &&
    tokenSessionVersion === user.sessionVersion
  );
}
