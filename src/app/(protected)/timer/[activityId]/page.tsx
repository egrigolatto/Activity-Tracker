import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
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
  if (open && open.activityId !== activity.id && open.status === "running") {
    // RN-11: hay otra corrida activa → se indica, no se duplica
    redirect(`/timer/${open.activityId}`);
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 py-10">
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">
        Temporizador
      </h1>
      <TimerApp
        activity={{
          id: activity.id,
          name: activity.name,
          categoryName: activity.categoryName,
        }}
        initialSession={open ? toSessionDto(open) : null}
      />
    </main>
  );
}
