import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = {
  title: "Nueva contraseña — Activity Tracker",
};

// Landing de deep-link con token en la URL: no hay shell estático útil, la
// página ES el dato. `instant = false` (fix [block] de cacheComponents) en
// lugar de pretender prerenderizar leyendo `params` fuera de <Suspense>.
export const instant = false;

export default async function ResetPasswordPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  return (
    <AuthShell
      title="Nueva contraseña"
      subtitle="Al cambiarla se cierran todas tus sesiones abiertas."
      backHref="/login"
      backLabel="Volver a iniciar sesión"
    >
      <ResetForm token={token} />
    </AuthShell>
  );
}
