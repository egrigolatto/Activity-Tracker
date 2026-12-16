import Link from "next/link";
import type { DashboardActivity } from "@/server/dashboard";
import type { InactivityLevel } from "@/lib/inactivity";

const dateFmt = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium" });

const LEVEL_CHIP: Record<InactivityLevel, string> = {
  none: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  green: "bg-green-100 text-green-800 dark:bg-green-950/60 dark:text-green-200",
  yellow:
    "bg-yellow-100 text-yellow-800 dark:bg-yellow-950/60 dark:text-yellow-200",
  red: "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-200",
};

const LEVEL_LABEL: Record<InactivityLevel, string> = {
  none: "Sin sesiones",
  green: "Al día",
  yellow: "En riesgo",
  red: "Abandonada",
};

function daysLabel(days: number): string {
  if (days === 0) return "hoy";
  if (days === 1) return "hace 1 día";
  return `hace ${days} días`;
}

export function DashboardCard({
  item,
  rank,
}: {
  item: DashboardActivity;
  rank: number;
}) {
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-black/[0.08] bg-white p-5 shadow-sm dark:border-white/10 dark:bg-zinc-900">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-semibold leading-tight">
          <span className="mr-2 text-xs font-normal text-zinc-400 tabular-nums">
            #{rank}
          </span>
          <Link href={`/activities/${item.id}`} className="hover:underline">
            {item.name}
          </Link>
        </h2>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${LEVEL_CHIP[item.level]}`}
          data-level={item.level}
        >
          {LEVEL_LABEL[item.level]}
        </span>
      </div>
      <p className="text-xs uppercase tracking-wide text-zinc-500">
        {item.categoryName} · creada {dateFmt.format(new Date(item.createdAt))}
        {item.lastSessionAt === null && (
          <span
            data-testid="sin-sesiones"
            className="ml-2 rounded bg-zinc-100 px-1.5 py-0.5 normal-case tracking-normal text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
          >
            sin sesiones
          </span>
        )}
      </p>
      <dl className="grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-xs text-zinc-500">Última actividad</dt>
          <dd className="font-medium tabular-nums">
            {item.lastSessionAt
              ? dateFmt.format(new Date(item.lastSessionAt))
              : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-500">Inactividad</dt>
          <dd className="font-medium tabular-nums">
            {item.lastSessionAt || item.level !== "none"
              ? daysLabel(item.daysSinceLastActivity)
              : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-500">Tiempo total</dt>
          <dd className="font-medium tabular-nums">
            {Math.round(item.totalMs / 60_000)} min
          </dd>
        </div>
      </dl>
      <div>
        <Link
          href={`/timer/${item.id}`}
          className="inline-block rounded-full bg-black px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
        >
          ▶ Trabajar ahora
        </Link>
      </div>
    </li>
  );
}
