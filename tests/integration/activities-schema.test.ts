import { afterAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { closeDb, getDb } from "@/db";
import { activities, categories, CATEGORY_SLUGS, users } from "@/db/schema";

// Integración T3.1: esquema de activities/categorías contra Neon real.

const hasDb = Boolean(process.env.DATABASE_URL);
const email = `e2e-t31-${Date.now()}@example.test`;
let userId = "";
let categoryId = "";

// Drizzle envuelve el error de Postgres en `cause` (lección D-29): se
// inspecciona toda la cadena.
function errorChain(e: unknown): string {
  const parts: string[] = [];
  let cur: unknown = e;
  while (cur instanceof Error) {
    parts.push(cur.message);
    cur = cur.cause;
  }
  return parts.join(" | ");
}

afterAll(async () => {
  if (!hasDb) return;
  await getDb().delete(users).where(eq(users.email, email));
  await closeDb();
});

describe.skipIf(!hasDb)("esquema activities (Fase 3)", () => {
  it("seed de categorías presente (6 slugs, idempotente por correr en CI)", async () => {
    const rows = await getDb()
      .select({ slug: categories.slug })
      .from(categories);
    const slugs = rows.map((r) => r.slug).sort();
    for (const s of CATEGORY_SLUGS) expect(slugs).toContain(s);
    const [cat] = await getDb()
      .select()
      .from(categories)
      .where(eq(categories.slug, "proyecto"));
    categoryId = cat.id;
  });

  it("crea actividad con defaults (status active, timestamps)", async () => {
    const [u] = await getDb()
      .insert(users)
      .values({ email })
      .returning({ id: users.id });
    userId = u.id;
    const [act] = await getDb()
      .insert(activities)
      .values({ userId, categoryId, name: "DocuMind", description: "pgvector" })
      .returning();
    expect(act.status).toBe("active");
    expect(act.createdAt).toBeInstanceOf(Date);
  });

  it("rechaza categoryId inexistente (FK restrict)", async () => {
    let chain = "";
    await getDb()
      .insert(activities)
      .values({
        userId,
        categoryId: "00000000-0000-4000-8000-000000000000",
        name: "rota",
      })
      .catch((e: unknown) => {
        chain = errorChain(e);
      });
    expect(chain).toMatch(/violates foreign key constraint|foreign key/i);
  });

  it("el enum de estado se impone a nivel BD (SQL crudo)", async () => {
    let chain = "";
    await getDb()
      .execute(
        `INSERT INTO activities (user_id, category_id, name, status) VALUES ('${userId}', '${categoryId}', 'x', 'destruida')`,
      )
      .catch((e: unknown) => {
        chain = errorChain(e);
      });
    expect(chain).toMatch(/invalid input value for enum/i);
  });

  it("borrar el usuario elimina sus actividades (D-08 cascade)", async () => {
    const [a] = await getDb()
      .select({ id: activities.id })
      .from(activities)
      .where(inArray(activities.userId, [userId]));
    expect(a).toBeTruthy();
    await getDb().delete(users).where(eq(users.id, userId));
    const left = await getDb()
      .select()
      .from(activities)
      .where(eq(activities.userId, userId));
    expect(left).toHaveLength(0);
    userId = ""; // ya no hay dueño; el afterAll es idempotente
  });
});
