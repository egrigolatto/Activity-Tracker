import { eq } from "drizzle-orm";
import Link from "next/link";
import { getDb } from "@/db";
import { activities } from "@/db/schema";
import { getOpenSession } from "@/server/session-service";
import { getCurrentUser } from "@/server/authz";

// RN-11 hecho visible: si el usuario tiene una corrida (o una interrumpida por
// resolver), se muestra en TODA página protegida; la interrumpida es ámbar y
// lleva al flujo de resolución (D-05).
export async function OpenSessionBanner() {
  const user = await getCurrentUser();
  if (!user) return null;
  const session = await getOpenSession(user.id);
  if (!session) return null;

  const [activity] = await getDb()
    .select({ name: activities.name, status: activities.status })
    .from(activities)
    .where(eq(activities.id, session.activityId))
    .limit(1);
  if (!activity) return null;

  if (session.status === "interrupted") {
    return (
      <div
        role="status"
        data-testid="banner-interrupted"
        className="bg-yellow-100 px-4 py-2 text-center text-sm text-yellow-900 dark:bg-yellow-950/60 dark:text-yellow-100"
      >
        Tenés una sesión interrumpida en «{activity.name}» —{" "}
        <Link
          href={`/timer/${session.activityId}`}
          className="font-medium underline"
        >
          confirmá el tiempo real
        </Link>
      </div>
    );
  }

  return (
    <div
      data-testid="banner-running"
      className="bg-green-100 px-4 py-2 text-center text-sm text-green-900 dark:bg-green-950/60 dark:text-green-100"
    >
      Corrida en curso en «{activity.name}» —{" "}
      <Link
        href={`/timer/${session.activityId}`}
        className="font-medium underline"
      >
        ver temporizador
      </Link>
    </div>
  );
}
