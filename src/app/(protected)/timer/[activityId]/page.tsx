import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { getActivity } from "@/server/activity-service";
import { getCurrentUser } from "@/server/authz";
import { getOpenSession } from "@/server/session-service";
import { toSessionDto } from "@/lib/session-dto";
import { TimerApp } from "../timer-app";

// Página del temporizador por actividad: ruta dinámica (lee sesión + params;
// `instant = false` como las otras rutas con datos request-time, D-28/D-31).
export const instant = false;

export const metadata: Metadata = { title: "Temporizador — Activity Tracker" };

export default async function TimerPage({
  params,
}: {
  params: Promise<{ activityId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { activityId } = await params;
  const activity = await getActivity(user.id, activityId);
  if (!activity) notFound();

  const open = await getOpenSession(user.id);
  if (open && open.activityId !== activity.id) {
    // RN-11: hay otra corrida abierta (running o interrupted) → resolverla
    // siempre en su propia actividad, nunca bajo el nombre de esta.
    redirect(`/timer/${open.activityId}`);
  }

  return (
    <main
      id="main"
      className="mx-auto w-full max-w-md px-4 py-10 sm:px-6 sm:py-14"
    >
      <BackLink href={`/activities/${activity.id}`} className="mb-6">
        Volver a la actividad
      </BackLink>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight sm:text-3xl">
        Temporizador
      </h1>
      <div className="rounded-2xl border border-black/[0.08] bg-white/85 p-6 shadow-sm backdrop-blur-sm sm:p-8 dark:border-white/10 dark:bg-zinc-900/70">
        <TimerApp
          activity={{
            id: activity.id,
            name: activity.name,
            categoryName: activity.categoryName,
            status: activity.status,
          }}
          initialSession={open ? toSessionDto(open) : null}
        />
      </div>
    </main>
  );
}
