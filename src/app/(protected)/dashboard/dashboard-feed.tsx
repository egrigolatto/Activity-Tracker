import { redirect } from "next/navigation";
import Link from "next/link";
import { getDashboardActivities } from "@/server/dashboard";
import { getCurrentUser } from "@/server/authz";
import { DashboardCard } from "./dashboard-card";

export async function DashboardFeed() {
  const user = await getCurrentUser();
  if (!user) redirect("/login"); // línea fina; el proxy ya filtra (RNF-02/D-28)
  const items = await getDashboardActivities(user.id);

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-black/15 p-10 text-center dark:border-white/15">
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
