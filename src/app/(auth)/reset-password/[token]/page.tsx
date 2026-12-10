import type { Metadata } from "next";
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
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          Nueva contraseña
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Al cambiarla se cierran todas tus sesiones abiertas.
        </p>
      </header>
      <ResetForm token={token} />
    </main>
  );
}
