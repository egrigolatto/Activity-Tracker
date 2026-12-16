import Link from "next/link";
import type { ActivityView } from "@/server/activity-service";
import { STATUS_CHIP_CLASSES, STATUS_LABELS } from "@/lib/labels";
import { StatusButtons } from "./status-buttons";
import { DeleteButton } from "./delete-button";

const dateFmt = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium" });

export function ActivityCard({ activity }: { activity: ActivityView }) {
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-black/[0.08] bg-white p-5 shadow-sm dark:border-white/10 dark:bg-zinc-900">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-semibold leading-tight">
          <Link href={`/activities/${activity.id}`} className="hover:underline">
            {activity.name}
          </Link>
        </h2>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CHIP_CLASSES[activity.status]}`}
        >
          {STATUS_LABELS[activity.status]}
        </span>
      </div>
      <p className="text-xs uppercase tracking-wide text-zinc-500">
        {activity.categoryName} · creada{" "}
        {dateFmt.format(new Date(activity.createdAt))}
      </p>
      {activity.description && (
        <p className="line-clamp-2 text-sm text-zinc-600 dark:text-zinc-400">
          {activity.description}
        </p>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-black/5 pt-3 dark:border-white/5">
        <Link
          href={`/timer/${activity.id}`}
          className="rounded-full bg-black px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
        >
          ▶ Trabajar
        </Link>
        <Link
          href={`/activities/${activity.id}/edit`}
          className="rounded-full border border-black/15 px-3 py-1 text-xs font-medium transition-colors hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
        >
          Editar
        </Link>
        <StatusButtons id={activity.id} status={activity.status} />
        <span className="ml-auto">
          <DeleteButton
            id={activity.id}
            name={activity.name}
            sessionCount={activity.sessionCount}
          />
        </span>
      </div>
    </li>
  );
}
