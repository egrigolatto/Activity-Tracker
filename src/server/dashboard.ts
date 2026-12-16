import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { inactivityLevel, type InactivityLevel } from "@/lib/inactivity";

// Dashboard (Fase 4→5). Reglas RN-02..06/RN-D2:
// - Solo `active`; orden dinámico por COALESCE(última sesión completed,
//   created_at) ASC (la más abandonada primero) — D-18 completo.
// - Nada derivado se almacena: última sesión, tiempo total y días se calculan
//   en esta única consulta agregada (RNF-12), con índices de apoyo creados en
//   T3.1/T5.1 (sessions_activity_started_idx).

export type DashboardActivity = {
  id: string;
  name: string;
  categorySlug: string;
  categoryName: string;
  createdAt: Date;
  lastSessionAt: Date | null;
  sessionCount: number;
  totalMs: number;
  daysSinceLastActivity: number;
  level: InactivityLevel;
};

export async function getDashboardActivities(
  userId: string,
  now: Date = new Date(),
): Promise<DashboardActivity[]> {
  const { rows } = await getDb().execute<{
    id: string;
    name: string;
    categorySlug: string;
    categoryName: string;
    createdAt: Date;
    lastSessionAt: Date | null;
    sessionCount: number | string;
    totalMs: number | string;
  }>(sql`
    SELECT
      a.id,
      a.name,
      c.slug          AS "categorySlug",
      c.name          AS "categoryName",
      a.created_at    AS "createdAt",
      m.last_at       AS "lastSessionAt",
      COALESCE(m.sess_count, 0) AS "sessionCount",
      COALESCE(m.total_ms, 0)   AS "totalMs"
    FROM activities a
    JOIN categories c ON c.id = a.category_id
    LEFT JOIN LATERAL (
      SELECT
        max(fi.ended_at) AS last_at,
        count(DISTINCT s.id)::int AS sess_count,
        coalesce(
          sum(
            greatest(extract(epoch FROM (fi.ended_at - fi.started_at)), 0) *
              1000
          ),
          0
        )::bigint AS total_ms
      FROM sessions s
      JOIN focus_intervals fi
        ON fi.session_id = s.id AND fi.ended_at IS NOT NULL
      WHERE s.activity_id = a.id AND s.status = 'completed'
    ) m ON true
    WHERE a.user_id = ${userId} AND a.status = 'active'
    ORDER BY COALESCE(m.last_at, a.created_at) ASC
  `);

  return rows.map((r) => {
    // execute crudo no garantiza instancias Date (según tipo inferido por el
    // driver); normalizamos para el cálculo puro.
    const createdAt =
      r.createdAt instanceof Date ? r.createdAt : new Date(r.createdAt);
    const lastSessionAt =
      r.lastSessionAt == null
        ? null
        : r.lastSessionAt instanceof Date
          ? r.lastSessionAt
          : new Date(r.lastSessionAt);
    const { level: computedLevel, days } = inactivityLevel(
      lastSessionAt ?? createdAt,
      now,
    );
    const level = lastSessionAt === null ? "none" : computedLevel;
    return {
      id: r.id,
      name: r.name,
      categorySlug: r.categorySlug,
      categoryName: r.categoryName,
      createdAt,
      lastSessionAt,
      sessionCount: Number(r.sessionCount),
      totalMs: Number(r.totalMs),
      daysSinceLastActivity: days,
      level,
    };
  });
}
