import type { ActivityStatus } from "@/lib/validations/activity";

// Etiquetas de UI (español) separadas del dominio (valores enum en inglés).
export const STATUS_LABELS: Record<ActivityStatus, string> = {
  active: "Activa",
  paused: "Pausada",
  completed: "Completada",
  archived: "Archivada",
};

export const STATUS_CHIP_CLASSES: Record<ActivityStatus, string> = {
  active:
    "bg-green-100 text-green-800 dark:bg-green-950/60 dark:text-green-200",
  paused:
    "bg-yellow-100 text-yellow-800 dark:bg-yellow-950/60 dark:text-yellow-200",
  completed: "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200",
  archived: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
};

export function transitionVerb(
  from: ActivityStatus,
  to: ActivityStatus,
): string {
  switch (to) {
    case "active":
      return from === "paused" ? "Reanudar" : "Reactivar";
    case "paused":
      return "Pausar";
    case "completed":
      return "Completar";
    case "archived":
      return "Archivar";
  }
}
