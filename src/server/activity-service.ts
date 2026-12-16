import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { activities, categories } from "@/db/schema";
import {
  allowedTransitions,
  createActivitySchema,
  isValidStatusTransition,
  updateActivitySchema,
  type ActivityStatus,
} from "@/lib/validations/activity";

// Servicio de actividades (Fase 3). RN-01/RN-15: CADA operación recibe el
// userId del dueño y filtra por él a nivel de query (nunca "traer y mirar"):
// un id ajeno se comporta como inexistente (404, no 403 — RF-05).

export type ActivityView = {
  id: string;
  name: string;
  description: string | null;
  status: ActivityStatus;
  categoryId: string;
  categorySlug: string;
  categoryName: string;
  createdAt: Date;
  updatedAt: Date;
  /** derivado en consulta (RNF-12): sesiones registradas de la actividad */
  sessionCount: number;
};

export type ServiceError = {
  ok: false;
  error: "invalid_input" | "not_found" | "invalid_transition";
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  allowed?: readonly ActivityStatus[];
};

export type ServiceResult<T> = { ok: true; data: T } | ServiceError;

const selectShape = {
  id: activities.id,
  name: activities.name,
  description: activities.description,
  status: activities.status,
  categoryId: activities.categoryId,
  createdAt: activities.createdAt,
  updatedAt: activities.updatedAt,
  categorySlug: categories.slug,
  categoryName: categories.name,
  sessionCount: sql<number>`(
    select count(*)::int from sessions s
    where s.activity_id = ${activities.id}
      and s.user_id = ${activities.userId}
  )`,
};

const ownerAndId = (userId: string, id: string) =>
  and(eq(activities.userId, userId), eq(activities.id, id));

// Un id malformado no debe llegar a Postgres (uuid inválido → error 22P02/500):
// se comporta como inexistente (RF-05/RN-15).
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function categoryBySlug(slug: string) {
  const [cat] = await getDb()
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.slug, slug))
    .limit(1);
  return cat ?? null;
}

/** Catálogo para los selects de la UI (tabla seed, D-12). */
export async function listCategories() {
  return getDb()
    .select({ slug: categories.slug, name: categories.name })
    .from(categories)
    .orderBy(categories.name);
}

// INSERT/UPDATE ... RETURNING solo admite columnas de activities (los campos
// de categories se obtienen al releer la vista con el join).

export async function createActivity(
  userId: string,
  input: unknown, // se valida acá (safeParse); el tipo de llegada es laxo a propósito
): Promise<ServiceResult<ActivityView>> {
  const parsed = createActivitySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "invalid_input",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }
  const category = await categoryBySlug(parsed.data.categorySlug);
  if (!category) {
    return {
      ok: false,
      error: "invalid_input",
      fieldErrors: { categorySlug: ["Categoría desconocida."] },
    };
  }
  const [row] = await getDb()
    .insert(activities)
    .values({
      userId,
      categoryId: category.id,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
    })
    .returning({ id: activities.id });
  const view = await getActivity(userId, row.id);
  if (!view) throw new Error("creada pero ilegible (imposible salvo race)");
  return { ok: true, data: view };
}

/** Lista de las propias del usuario (RF-08). */
export async function listActivities(userId: string): Promise<ActivityView[]> {
  return getDb()
    .select(selectShape)
    .from(activities)
    .innerJoin(categories, eq(activities.categoryId, categories.id))
    .where(eq(activities.userId, userId))
    .orderBy(desc(activities.createdAt));
}

export async function getActivity(
  userId: string,
  id: string,
): Promise<ActivityView | null> {
  if (!UUID_RE.test(id)) return null;
  const [row] = await getDb()
    .select(selectShape)
    .from(activities)
    .innerJoin(categories, eq(activities.categoryId, categories.id))
    .where(ownerAndId(userId, id))
    .limit(1);
  return row ?? null;
}

export async function updateActivity(
  userId: string,
  id: string,
  // todo string (sin literales): la validación fina la hace Zod abajo
  input: { name?: string; description?: string; categorySlug?: string },
): Promise<ServiceResult<ActivityView>> {
  if (!UUID_RE.test(id)) return { ok: false, error: "not_found" };
  const parsed = updateActivitySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "invalid_input",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (parsed.data.name !== undefined) patch.name = parsed.data.name;
  if (input.description !== undefined)
    patch.description = input.description.trim() || null;
  if (parsed.data.categorySlug !== undefined) {
    const category = await categoryBySlug(parsed.data.categorySlug);
    if (!category)
      return {
        ok: false,
        error: "invalid_input",
        fieldErrors: { categorySlug: ["Categoría desconocida."] },
      };
    patch.categoryId = category.id;
  }
  const [row] = await getDb()
    .update(activities)
    .set(patch)
    .where(ownerAndId(userId, id))
    .returning({ id: activities.id });
  if (!row) return { ok: false, error: "not_found" };
  const view = await getActivity(userId, id);
  if (!view) return { ok: false, error: "not_found" };
  return { ok: true, data: view };
}

export async function changeActivityStatus(
  userId: string,
  id: string,
  to: ActivityStatus,
): Promise<ServiceResult<ActivityView>> {
  const current = await getActivity(userId, id);
  if (!current) return { ok: false, error: "not_found" };
  if (!isValidStatusTransition(current.status, to)) {
    return {
      ok: false,
      error: "invalid_transition",
      message: `No se puede pasar de ${current.status} a ${to}.`,
      allowed: allowedTransitions(current.status),
    };
  }
  const [row] = await getDb()
    .update(activities)
    .set({ status: to, updatedAt: new Date() })
    .where(ownerAndId(userId, id))
    .returning({ id: activities.id });
  if (!row) return { ok: false, error: "not_found" };
  const view = await getActivity(userId, id);
  if (!view) return { ok: false, error: "not_found" };
  return { ok: true, data: view };
}

/**
 * Datos para la confirmación de borrado (RF-10/D-08): nombre y sesiones que se
 * pierden (conteo real desde Fase 5, D-08 cascade).
 */
export async function getActivityDeletionInfo(
  userId: string,
  id: string,
): Promise<{ id: string; name: string; sessionCount: number } | null> {
  const activity = await getActivity(userId, id);
  if (!activity) return null;
  return {
    id: activity.id,
    name: activity.name,
    sessionCount: Number(activity.sessionCount),
  };
}

export async function deleteActivity(
  userId: string,
  id: string,
): Promise<ServiceResult<true>> {
  if (!UUID_RE.test(id)) return { ok: false, error: "not_found" };
  const [removed] = await getDb()
    .delete(activities)
    .where(ownerAndId(userId, id))
    .returning({ id: activities.id });
  if (!removed) return { ok: false, error: "not_found" };
  return { ok: true, data: true };
}
