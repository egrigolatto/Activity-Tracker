import Link from "next/link";
import { getCurrentUser } from "@/server/authz";
import { listMcpTokens } from "@/server/mcp-token-service";
import { logoutAction } from "./actions";
import { McpTokens, type McpTokenDto } from "./mcp-tokens";
import { ProfileForm } from "./profile-form";
import { DeleteAccountForm } from "./delete-account-form";
import { SessionExpiredRedirect } from "@/components/session-expired-redirect";

// Server Component dinámico tras el límite <Suspense> de page.tsx. Revalida
// la sesión contra BD (D-22). Sin sesión válida NO se usa redirect() del
// servidor (bajo PPR no mueve la URL en carga dura — D-28): se renderiza el
// componente cliente que fuerza router.replace. Nunca se muestran datos.
export async function AccountContent() {
  const user = await getCurrentUser();
  if (!user) return <SessionExpiredRedirect />;

  const mcpTokens: McpTokenDto[] = (await listMcpTokens(user.id)).map((t) => ({
    id: t.id,
    name: t.name,
    tokenPrefix: t.tokenPrefix,
    scopes: t.scopes,
    createdAt: t.createdAt.toISOString(),
    lastUsedAt: t.lastUsedAt?.toISOString() ?? null,
  }));

  return (
    <>
      <dl className="rounded-xl border border-black/[0.06] bg-zinc-50/70 p-4 text-sm dark:border-white/[0.07] dark:bg-white/[0.03]">
        <div>
          <dt className="text-xs text-zinc-500">Email</dt>
          <dd className="mt-0.5 font-medium break-all">{user.email}</dd>
        </div>
      </dl>
      <section
        aria-labelledby="profile-heading"
        className="space-y-3 border-t border-black/[0.07] pt-5 dark:border-white/10"
      >
        <h2 id="profile-heading" className="text-base font-semibold">
          Datos personales
        </h2>
        <ProfileForm initialName={user.name} />
      </section>
      <div className="space-y-2">
        <Link
          href="/dashboard"
          className="block rounded-full bg-zinc-900 px-5 py-2.5 text-center text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          Panel
        </Link>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Link
            href="/activities"
            className="flex-1 rounded-full border border-black/15 px-5 py-2.5 text-center text-sm font-medium transition-colors hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
          >
            Mis actividades
          </Link>
          <form action={logoutAction} className="flex-1">
            <button
              type="submit"
              className="w-full rounded-full border border-black/15 px-5 py-2.5 text-sm font-medium transition-colors hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/10"
            >
              Cerrar sesión
            </button>
          </form>
        </div>
      </div>
      <McpTokens tokens={mcpTokens} />
      <DeleteAccountForm email={user.email} hasPassword={user.hasPassword} />
    </>
  );
}
