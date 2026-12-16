import Link from "next/link";
import { getCurrentUser } from "@/server/authz";

// CTAs de la landing dependientes de la sesión: solo se ofrecen a anónimos.
// Server Component detrás de <Suspense> (D-28: el resto de la home es shell
// estático, leer sesión es request-time).
export async function HomeCta() {
  const user = await getCurrentUser();
  if (user) return null;

  return (
    <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
      <Link
        href="/register"
        className="rounded-full bg-zinc-900 px-6 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
      >
        Crear cuenta
      </Link>
      <Link
        href="/login"
        className="rounded-full border border-black/15 bg-white/60 px-6 py-3 text-sm font-medium backdrop-blur-sm transition-colors hover:bg-white dark:border-white/15 dark:bg-white/5 dark:hover:bg-white/10"
      >
        Iniciar sesión
      </Link>
    </div>
  );
}
