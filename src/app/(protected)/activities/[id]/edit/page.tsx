import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { getActivity, listCategories } from "@/server/activity-service";
import { getCurrentUser } from "@/server/authz";
import { updateActivityAction } from "../../actions";
import { ActivityForm } from "../../activity-form";

export const metadata: Metadata = {
  title: "Editar actividad — Activity Tracker",
};

// Ruta 100% dinámica por id (mismo criterio que /reset-password/[token]):
// bajo PPR, resolver `params` dentro de <Suspense> con navegación SPA dejaba
// el formulario montado pero oculto; `instant = false` hace la página
// bloqueante y el redirect()/notFound() quedan como 3xx reales.
export const instant = false;

export default async function EditActivityPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;
  const activity = await getActivity(user.id, id);
  if (!activity) notFound(); // ajenas e inexistentes, indistinguibles (RF-05)
  const categories = await listCategories();

  return (
    <main
      id="main"
      className="mx-auto w-full max-w-lg px-4 py-10 sm:px-6 sm:py-14"
    >
      <BackLink href={`/activities/${activity.id}`} className="mb-6">
        Volver al detalle
      </BackLink>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight sm:text-3xl">
        Editar actividad
      </h1>
      <div className="rounded-2xl border border-black/[0.08] bg-white/85 p-6 shadow-sm backdrop-blur-sm sm:p-8 dark:border-white/10 dark:bg-zinc-900/70">
        <ActivityForm
          action={updateActivityAction}
          categories={categories}
          submitLabel="Guardar cambios"
          initial={{
            id: activity.id,
            name: activity.name,
            description: activity.description ?? "",
            categorySlug: activity.categorySlug,
          }}
        />
      </div>
    </main>
  );
}
