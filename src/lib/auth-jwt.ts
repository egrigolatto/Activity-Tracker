import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";

// Callbacks de Auth.js separados para ser testeables. Contexto: en OAuth el
// adapter entrega un AdapterUser ESTÁNDAR (id/email/name/image) sin nuestros
// campos extra, así que el claim sessionVersion puede faltar en el JWT de un
// login Google recién creado. Lo hidratamos desde la BD una sola vez; si la
// cuenta ya no existe, se vacía el token (el DAL tratará eso como sin sesión).
export async function hydrateJwtToken(
  token: { id?: string; sessionVersion?: number },
  user?: { id?: string; sessionVersion?: number },
): Promise<{ id?: string; sessionVersion?: number }> {
  if (user?.id) {
    token.id = user.id;
    if (typeof user.sessionVersion === "number") {
      token.sessionVersion = user.sessionVersion;
    }
  }
  if (token.id && typeof token.sessionVersion !== "number") {
    const [row] = await getDb()
      .select({ v: users.sessionVersion })
      .from(users)
      .where(eq(users.id, token.id))
      .limit(1);
    if (!row) {
      delete token.id;
      delete token.sessionVersion;
      return token;
    }
    token.sessionVersion = row.v;
  }
  return token;
}
