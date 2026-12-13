import { z } from "zod";
import { CATEGORY_SLUGS } from "@/db/schema";

// Validaciones de actividades (RF-07..RF-11). Límites de longitud: bounds
// defensivos de entrada (RNF-04), no reglas de producto.
export const ACTIVITY_STATUSES = [
  "active",
  "paused",
  "completed",
  "archived",
] as const;

export const statusSchema = z.enum(ACTIVITY_STATUSES);
export type ActivityStatus = z.infer<typeof statusSchema>;

// Tabla de transiciones del domain-model:
//   active ⇄ paused ; active ⇄ completed (RN-14 reactivación) ;
//   active|paused|completed → archived ; archived → active
// (no archived→paused/completed: volver de archivado pasa por activo)
const TRANSITIONS: Record<ActivityStatus, readonly ActivityStatus[]> = {
  active: ["paused", "completed", "archived"],
  paused: ["active", "archived"],
  completed: ["active", "archived"],
  archived: ["active"],
};

export function isValidStatusTransition(
  from: ActivityStatus,
  to: ActivityStatus,
): boolean {
  return from !== to && TRANSITIONS[from].includes(to);
}

export function allowedTransitions(
  from: ActivityStatus,
): readonly ActivityStatus[] {
  return TRANSITIONS[from];
}

export const createActivitySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio.")
    .max(120, "El nombre no puede superar 120 caracteres."),
  description: z
    .string()
    .trim()
    .max(2000, "La descripción no puede superar 2000 caracteres.")
    .transform((v) => (v === "" ? undefined : v))
    .optional(),
  categorySlug: z.enum(CATEGORY_SLUGS, {
    error: (iss) =>
      iss.input === undefined
        ? "Elegí una categoría."
        : "Categoría desconocida.",
  }),
});

export const updateActivitySchema = z.object({
  name: createActivitySchema.shape.name.optional(),
  description: z
    .string()
    .trim()
    .max(2000, "La descripción no puede superar 2000 caracteres.")
    .optional(), // undefined = sin cambio; "" = limpiar
  categorySlug: createActivitySchema.shape.categorySlug.optional(),
});

export type CreateActivityInput = z.input<typeof createActivitySchema>;
export type UpdateActivityInput = z.input<typeof updateActivitySchema>;
