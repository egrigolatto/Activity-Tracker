import { SessionExpiredRedirect } from "@/components/session-expired-redirect";
import { getCurrentUser } from "@/server/authz";
import { listCategories } from "@/server/activity-service";
import { createActivityAction } from "../actions";
import { ActivityForm } from "../activity-form";

// Dentro de <Suspense>: lee sesión + catálogo de categorías (request-time).
export async function NewActivityForm() {
  const user = await getCurrentUser();
  if (!user) return <SessionExpiredRedirect />; // D-28: sin redirect en stream
  const categories = await listCategories();
  return (
    <ActivityForm
      action={createActivityAction}
      categories={categories}
      submitLabel="Crear actividad"
      initial={{ name: "", description: "", categorySlug: "proyecto" }}
    />
  );
}
