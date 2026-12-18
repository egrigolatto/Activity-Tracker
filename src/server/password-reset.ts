import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { mcpTokens, passwordResetTokens, users } from "@/db/schema";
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
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + RESET_TTL_MINUTES * 60_000);

  const created = await getDb().transaction(async (tx) => {
    // Lock por usuario: dos pedidos concurrentes no pueden dejar dos links
    // vivos (el segundo invalida el del primero y queda solo el suyo).
    const [user] = await tx
      .select({ id: users.id, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.email, normalized))
      .for("update")
      .limit(1);
    // D-24/RF-04: las cuentas solo-Google no tienen contraseña que resetear.
    if (!user || !user.passwordHash) return false;

    await tx
      .update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(passwordResetTokens.userId, user.id),
          isNull(passwordResetTokens.usedAt),
        ),
      );
    await tx.insert(passwordResetTokens).values({
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt,
    });
    return true;
  });
  if (!created) return; // respuesta genérica al usuario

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
  const passwordHash = await hashPassword(newPassword);
  const ok = await db.transaction(async (tx) => {
    const now = new Date();
    // UPDATE condicional atómico: dos consumos concurrentes del mismo token
    // compiten por la fila; solo uno la reclama (isNull(usedAt) se re-evalúa).
    const [claimed] = await tx
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(
        and(
          eq(passwordResetTokens.tokenHash, hashToken(token)),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, now),
        ),
      )
      .returning({ userId: passwordResetTokens.userId });
    if (!claimed) return false;

    const [user] = await tx
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, claimed.userId))
      .limit(1);
    if (!user?.passwordHash) return false;

    await tx
      .update(users)
      .set({
        passwordHash,
        // incremento en SQL (no lectura+escritura): atómico por fila (D-22)
        sessionVersion: sql`${users.sessionVersion} + 1`,
        updatedAt: now,
      })
      .where(eq(users.id, claimed.userId));
    // Seguridad: restablecer la contraseña revoca también los tokens MCP.
    await tx
      .update(mcpTokens)
      .set({ revokedAt: now })
      .where(
        and(eq(mcpTokens.userId, claimed.userId), isNull(mcpTokens.revokedAt)),
      );
    return true;
  });
  return ok ? { ok: true } : { ok: false, error: "invalid_or_expired" };
}
