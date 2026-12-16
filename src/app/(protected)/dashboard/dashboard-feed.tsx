import Link from "next/link";
import { SessionExpiredRedirect } from "@/components/session-expired-redirect";
import { getDashboardActivities } from "@/server/dashboard";
import { getCurrentUser } from "@/server/authz";
import { DashboardCard } from "./dashboard-card";

export async function DashboardFeed() {
  const user = await getCurrentUser();
  if (!user) return <SessionExpiredRedirect />; // D-28: sin redirect en stream
  const items = await getDashboardActivities(user.id);

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-black/15 bg-white/50 p-10 text-center dark:border-white/15 dark:bg-white/[0.02]">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          No tenés actividades activas para seguir.
        </p>
        <Link
          href="/activities"
          className="mt-3 inline-block text-sm font-medium underline"
        >
          Gestionar actividades
        </Link>
      </div>
    );
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {items.map((item, index) => (
        <DashboardCard key={item.id} item={item} rank={index + 1} />
      ))}
    </ul>
  );
}
