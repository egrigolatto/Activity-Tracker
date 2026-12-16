import "server-only";
import Link from "next/link";
import { getCurrentUser } from "@/server/authz";

// Enlaces de navegación según la sesión real (DAL: cuenta viva + sessionVersion).
// Anónimo: nunca ve Panel/Actividades/Cuenta. Con sesión: ve los privados y no
// los de auth. Va detrás de <Suspense> en header/footer (lee sesión).

const ITEM =
  "rounded-full px-2.5 py-1.5 text-[13px] font-medium text-zinc-600 transition-colors hover:bg-black/[0.05] hover:text-zinc-900 sm:px-3.5 sm:text-sm dark:text-zinc-300 dark:hover:bg-white/[0.07] dark:hover:text-white";
const PRIMARY =
  "rounded-full bg-zinc-900 px-3 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-zinc-800 sm:px-4 sm:text-sm dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200";
const FOOTER_ANON =
  "transition-colors hover:text-zinc-900 dark:hover:text-zinc-100";

const PRIVATE_LINKS = [
  { href: "/dashboard", label: "Panel" },
  { href: "/activities", label: "Actividades" },
  { href: "/account", label: "Cuenta" },
] as const;

export async function SessionNav({
  variant,
}: {
  variant: "header" | "footer";
}) {
  const user = await getCurrentUser();

  if (!user) {
    if (variant === "footer") {
      return (
        <>
          <Link href="/login" className={FOOTER_ANON}>
            Iniciar sesión
          </Link>
          <Link href="/register" className={FOOTER_ANON}>
            Crear cuenta
          </Link>
        </>
      );
    }
    return (
      <>
        <Link href="/login" className={ITEM}>
          Iniciar sesión
        </Link>
        <Link href="/register" className={PRIMARY}>
          Crear cuenta
        </Link>
      </>
    );
  }

  return (
    <>
      {PRIVATE_LINKS.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={variant === "footer" ? FOOTER_ANON : ITEM}
        >
          {item.label}
        </Link>
      ))}
    </>
  );
}
