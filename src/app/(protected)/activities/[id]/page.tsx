import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getActivityDetail } from "@/server/activity-history";
import { getCurrentUser } from "@/server/authz";
import { formatDuration } from "@/lib/history";
import { STATUS_CHIP_CLASSES, STATUS_LABELS } from "@/lib/labels";
import { HistoryList, type HistoryItemDto } from "./history-list";

export const metadata: Metadata = {
  title: "Detalle de actividad — Activity Tracker",
};

// Ruta dinámica por id: `instant = false` por la misma razón que
// /activities/[id]/edit (params + redirect/notFound reales bajo cacheComponents).
export const instant = false;

const dateFmt = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium" });

function daysLabel(days: number): string {
  if (days === 0) return "hoy";
  if (days === 1) return "hace 1 día";
  return `hace ${days} días`;
}

export default async function ActivityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;
  const detail = await getActivityDetail(user.id, id);
  if (!detail) notFound(); // ajenas e inexistentes, indistinguibles (RF-05)

  const { metrics, history } = detail;
  const items: HistoryItemDto[] = history.map((s) => ({
    id: s.id,
    mode: s.mode,
    startedAt: s.startedAt.getTime(),
    endedAt: s.endedAt?.getTime() ?? null,
    comment: s.comment,
    totalMs: s.totalMs,
    intervalCount: s.intervalCount,
  }));

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10">
      <p className="mb-4 text-sm">
        <Link
          href="/activities"
          className="text-zinc-500 underline hover:text-zinc-800 dark:hover:text-zinc-200"
        >
          ← Mis actividades
        </Link>
      </p>

      <header className="mb-8 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1
            className="text-2xl font-semibold tracking-tight"
            data-testid="detail-name"
          >
            {detail.name}
          </h1>
          <p className="mt-1 text-xs uppercase tracking-wide text-zinc-500">
            {detail.categoryName} · creada{" "}
            {dateFmt.format(new Date(detail.createdAt))}
          </p>
          {detail.description && (
            <p
              data-testid="detail-description"
              className="mt-3 max-w-prose whitespace-pre-wrap text-sm text-zinc-600 dark:text-zinc-400"
            >
              {detail.description}
            </p>
          )}
        </div>
        <span
          data-testid="detail-status"
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CHIP_CLASSES[detail.status]}`}
        >
          {STATUS_LABELS[detail.status]}
        </span>
      </header>

      <section aria-label="Métricas" className="mb-8">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-black/10 bg-white p-3 shadow-sm dark:border-white/10 dark:bg-zinc-900">
            <dt className="text-xs text-zinc-500">Última sesión</dt>
            <dd
              className="mt-1 font-medium tabular-nums"
              data-testid="detail-last-session"
            >
              {metrics.lastSessionAt
                ? dateFmt.format(new Date(metrics.lastSessionAt))
                : "—"}
            </dd>
          </div>
          <div className="rounded-xl border border-black/10 bg-white p-3 shadow-sm dark:border-white/10 dark:bg-zinc-900">
            <dt className="text-xs text-zinc-500">Inactividad</dt>
            <dd
              className="mt-1 font-medium tabular-nums"
              data-testid="detail-days"
            >
              {metrics.level === "none"
                ? "—"
                : daysLabel(metrics.daysSinceLastActivity)}
            </dd>
          </div>
          <div className="rounded-xl border border-black/10 bg-white p-3 shadow-sm dark:border-white/10 dark:bg-zinc-900">
            <dt className="text-xs text-zinc-500">Tiempo total</dt>
            <dd
              className="mt-1 font-medium tabular-nums"
              data-testid="detail-total"
            >
              {metrics.sessionCount === 0
                ? "—"
                : formatDuration(metrics.totalMs)}
            </dd>
          </div>
          <div className="rounded-xl border border-black/10 bg-white p-3 shadow-sm dark:border-white/10 dark:bg-zinc-900">
            <dt className="text-xs text-zinc-500">Sesiones</dt>
            <dd
              className="mt-1 font-medium tabular-nums"
              data-testid="detail-count"
            >
              {metrics.sessionCount}
            </dd>
          </div>
        </dl>
      </section>

      <div className="mb-8 flex flex-wrap items-center gap-2">
        {detail.status === "active" && (
          <Link
            href={`/timer/${detail.id}`}
            className="rounded-full bg-black px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
          >
            ▶ Trabajar
          </Link>
        )}
        <Link
          href={`/activities/${detail.id}/edit`}
          className="rounded-full border border-black/15 px-4 py-1.5 text-sm font-medium transition-colors hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
        >
          Editar actividad
        </Link>
      </div>

      <section aria-labelledby="history-heading">
        <h2
          id="history-heading"
          className="mb-3 text-lg font-semibold tracking-tight"
        >
          Historial de sesiones
        </h2>
        <HistoryList activityId={detail.id} items={items} />
      </section>
    </main>
  );
}
