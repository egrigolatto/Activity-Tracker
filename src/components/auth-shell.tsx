import type { ReactNode } from "react";
import { BackLink } from "./back-link";

// Marco común de páginas de autenticación: tarjeta centrada con link de
// regreso, título y subtítulo. Mantiene el shell estático (sin datos
// request-time acá adentro).
export function AuthShell({
  title,
  subtitle,
  backHref,
  backLabel,
  children,
}: {
  title: string;
  subtitle: string;
  backHref: string;
  backLabel: string;
  children: ReactNode;
}) {
  return (
    <main
      id="main"
      className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10 sm:py-16"
    >
      <div className="rounded-2xl border border-black/[0.08] bg-white/85 p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_24px_48px_-32px_rgba(0,0,0,0.22)] backdrop-blur-sm sm:p-8 dark:border-white/10 dark:bg-zinc-900/70 dark:shadow-none">
        <BackLink href={backHref} className="mb-6">
          {backLabel}
        </BackLink>
        <header className="mb-6 space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            {subtitle}
          </p>
        </header>
        <div className="space-y-4">{children}</div>
      </div>
    </main>
  );
}
