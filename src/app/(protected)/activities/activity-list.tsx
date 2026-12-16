import Link from "next/link";
import { SessionExpiredRedirect } from "@/components/session-expired-redirect";
import { listActivities } from "@/server/activity-service";
import { getCurrentUser } from "@/server/authz";
import { ActivityCard } from "./activity-card";

export async function ActivityList() {
  const user = await getCurrentUser();
  if (!user) return <SessionExpiredRedirect />; // D-28: sin redirect en stream

  const activities = await listActivities(user.id);

  if (activities.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-black/15 bg-white/50 p-10 text-center dark:border-white/15 dark:bg-white/[0.02]">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Todavía no hay actividades.
        </p>
        <Link
          href="/activities/new"
          className="mt-3 inline-block text-sm font-medium underline"
        >
          Crear la primera
        </Link>
      </div>
    );
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {activities.map((activity) => (
        <ActivityCard key={activity.id} activity={activity} />
      ))}
    </ul>
  );
}
