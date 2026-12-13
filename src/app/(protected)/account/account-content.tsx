import Link from "next/link";
import { getCurrentUser } from "@/server/authz";
import { logoutAction } from "./actions";
import { SessionExpiredRedirect } from "./session-expired-redirect";

// Server Component dinámico tras el límite <Suspense> de page.tsx. Revalida
// la sesión contra BD (D-22). Sin sesión válida NO se usa redirect() del
// servidor (bajo PPR no mueve la URL en carga dura — D-28): se renderiza el
// componente cliente que fuerza router.replace. Nunca se muestran datos.
export async function AccountContent() {
  const user = await getCurrentUser();
  if (!user) return <SessionExpiredRedirect />;

  return (
    <>
      <dl className="space-y-1 text-sm">
        <dt className="text-zinc-500">Email</dt>
        <dd className="font-medium">{user.email}</dd>
        {user.name && (
          <>
            <dt className="text-zinc-500">Nombre</dt>
            <dd className="font-medium">{user.name}</dd>
          </>
        )}
      </dl>
      <div className="flex gap-3">
        <Link
          href="/activities"
          className="flex-1 rounded-full border border-black/15 px-5 py-2.5 text-center text-sm font-medium transition-colors hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
        >
          Mis actividades
        </Link>
        <Link
          href="/dashboard"
          className="flex-1 rounded-full bg-black px-5 py-2.5 text-center text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
        >
          Panel
        </Link>
        <form action={logoutAction}>
          <button
            type="submit"
            className="rounded-full border border-black/15 px-5 py-2.5 text-sm font-medium transition-colors hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
          >
            Cerrar sesión
          </button>
        </form>
      </div>
    </>
  );
}
