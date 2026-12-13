import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { activities, categories } from "@/db/schema";
import { inactivityLevel, type InactivityLevel } from "@/lib/inactivity";

// Dashboard (Fase 4). Solo actividades `active` (RN-05/06) ordenadas por la
// fecha base de inactividad: en F4 es created_at (no hay sesiones aún); en F5
// pasa a COALESCE(última sesión completed, created_at) sin cambiar la forma
// de DashboardActivity (D-18). Ningún valor derivado se almacena (RNF-12):
// días y nivel se calculan acá, sobre reloj inyectable.

export type DashboardActivity = {
  id: string;
  name: string;
  categorySlug: string;
  categoryName: string;
  createdAt: Date;
  /** null hasta que existan sesiones (F5). RN-02. */
  lastSessionAt: Date | null;
  /** ms efectivos; 0 hasta F5 (sin tabla sessions). RF-14. */
  totalMs: number;
  daysSinceLastActivity: number;
  level: InactivityLevel;
};

export async function getDashboardActivities(
  userId: string,
  now: Date = new Date(),
): Promise<DashboardActivity[]> {
  const rows = await getDb()
    .select({
      id: activities.id,
      name: activities.name,
      createdAt: activities.createdAt,
      categorySlug: categories.slug,
      categoryName: categories.name,
    })
    .from(activities)
    .innerJoin(categories, eq(activities.categoryId, categories.id))
    .where(and(eq(activities.userId, userId), eq(activities.status, "active")))
    .orderBy(asc(activities.createdAt));

  return rows.map((r) => {
    const { level, days } = inactivityLevel(r.createdAt, now);
    return {
      id: r.id,
      name: r.name,
      categorySlug: r.categorySlug,
      categoryName: r.categoryName,
      createdAt: r.createdAt,
      lastSessionAt: null,
      totalMs: 0,
      daysSinceLastActivity: days,
      level,
    };
  });
}
