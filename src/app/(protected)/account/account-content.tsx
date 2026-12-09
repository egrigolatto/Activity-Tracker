import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/authz";
import { logoutAction } from "./actions";

// Server Component dinámico tras el límite <Suspense> de page.tsx. Lee la
// sesión y revalida sessionVersion contra BD (D-22). Sin sesión válida →
// /login. El redirect ocurre en la fase de streaming de la request.
export async function AccountContent() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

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
      <form action={logoutAction}>
        <button
          type="submit"
          className="w-full rounded-full border border-black/15 px-5 py-2.5 text-sm font-medium transition-colors hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
        >
          Cerrar sesión
        </button>
      </form>
    </>
  );
}
