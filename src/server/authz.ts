import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { isSessionVersionValid } from "@/server/user-service";

export type CurrentUser = {
  id: string;
  email: string;
  name: string | null;
  hasPassword: boolean;
};

/**
 * Única fuente de "quién es el usuario actual" (T2.3 middleware + páginas +
 * actions). El claim del token NO basta: se revalida contra la BD que la
 * sesión sigue vigente (cuenta viva + sessionVersion, D-22). Devuelve null si
 * no hay sesión válida; nunca lanza.
 */
// cache() (React) deduplica la lectura dentro de un mismo render: header,
// footer, banner y página comparten una sola consulta a BD por request.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // Auth.js @auth/core llama a crypto.getRandomValues() al resolver la sesión;
  // bajo cacheComponents eso dispara blocking-prerender-crypto si ocurre
  // durante el prerender del shell. `io()` suspende el prerender acá y el
  // resto corre en request-time (en server actions resuelve inmediato).
  await io();
  const session = await auth();
  const userId = session?.user?.id;
  const tokenVersion = session?.user?.sessionVersion;
  if (!userId || typeof tokenVersion !== "number") return null;

  const [row] = await getDb()
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      passwordHash: users.passwordHash,
      sessionVersion: users.sessionVersion,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!row) return null; // cuenta eliminada
  if (!isSessionVersionValid(row, tokenVersion)) return null; // revocada (D-22)
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    hasPassword: Boolean(row.passwordHash),
  };
});

/** Guard para páginas privadas: sin sesión válida → /login. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
