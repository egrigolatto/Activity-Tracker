"use server";

import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { signOut } from "@/lib/auth";
import { getCurrentUser } from "@/server/authz";

/**
 * Cierre de sesión (RF-03/D-22): incrementa sessionVersion para revocar
 * también copias robadas del JWE (todas las sesiones del usuario) y luego
 * limpia la cookie. También es la salida correcta de una sesión REVOCADA:
 * navegar a /login sin limpiar la cookie rebotaría en el proxy.
 */
export async function logoutAction() {
  const user = await getCurrentUser();
  if (user) {
    await getDb()
      .update(users)
      .set({
        sessionVersion: sql`${users.sessionVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));
  }
  await signOut({ redirectTo: "/login" });
}
