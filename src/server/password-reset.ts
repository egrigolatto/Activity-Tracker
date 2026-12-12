import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { passwordResetTokens, users } from "@/db/schema";
import { hashPassword } from "@/lib/password";
import { sendEmail } from "./email";

// RF-04 + D-09. Decidores de seguridad:
// - Se persiste solo SHA-256 del token: una filtración de BD/logs no concede
//   acceso; el crudo viaja únicamente por el email.
// - Un solo uso (usedAt) y un link activo por usuario (los pendientes se
//   invalidan al pedir otro).
// - TTL corto (30 min).
// - Al completar: nueva contraseña + sessionVersion+1 → todas las sesiones
//   JWE anteriores quedan revocadas (D-22).
// - requestPasswordReset es genérica (nunca revela si el email existe).

export const RESET_TTL_MINUTES = 30;

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// Solo orígenes que controlamos: evita que un Origin forjado derive links de
// phishing en los emails (el header lo manda el cliente).
function trustedRequestOrigin(origin: string | null): string | null {
  if (!origin) return null;
  try {
    const host = new URL(origin).host;
    if (
      /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
      host.endsWith(".vercel.app")
    )
      return origin;
  } catch {
    // origin malformado
  }
  return null;
}

/** Siempre ok visible; los errores reales van al log del servidor. */
export async function requestPasswordReset(
  email: string,
  requestOrigin: string | null,
): Promise<void> {
  const normalized = email.trim().toLowerCase();
  const [user] = await getDb()
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalized))
    .limit(1);
  if (!user) return; // respuesta genérica al usuario

  // un solo link vivo por cuenta
  await getDb()
    .update(passwordResetTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(passwordResetTokens.userId, user.id),
        isNull(passwordResetTokens.usedAt),
      ),
    );

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + RESET_TTL_MINUTES * 60_000);
  await getDb()
    .insert(passwordResetTokens)
    .values({ userId: user.id, tokenHash: hashToken(token), expiresAt });

  const baseUrl =
    trustedRequestOrigin(requestOrigin) ??
    process.env.AUTH_URL ??
    "http://localhost:3000";
  const link = `${baseUrl}/reset-password/${token}`;
  await sendEmail({
    to: normalized,
    subject: "Restablecé tu contraseña — Activity Tracker",
    html: `<p>Recibimos un pedido para restablecer tu contraseña.</p>
<p><a href="${link}">Elegir una contraseña nueva</a></p>
<p>El enlace vence en ${RESET_TTL_MINUTES} minutos. Si no fuiste vos, ignorá este email.</p>`,
  });
}

export type ResetResult =
  { ok: true } | { ok: false; error: "invalid_or_expired" };

export async function completePasswordReset(
  token: string,
  newPassword: string,
): Promise<ResetResult> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(passwordResetTokens)
    .where(
      and(
        eq(passwordResetTokens.tokenHash, hashToken(token)),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!row) return { ok: false, error: "invalid_or_expired" };

  const passwordHash = await hashPassword(newPassword);
  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        passwordHash,
        // incremento en SQL (no lectura+escritura): atómico por fila (D-22)
        sessionVersion: sql`${users.sessionVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, row.userId));
    await tx
      .update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(eq(passwordResetTokens.id, row.id));
  });
  return { ok: true };
}
