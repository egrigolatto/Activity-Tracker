import { Suspense } from "react";
import { LogoMark } from "./logo";
import { SessionNav } from "./session-nav";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-black/[0.06] dark:border-white/[0.07]">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:flex-row sm:items-start sm:justify-between sm:px-6 sm:py-10">
        <div className="flex items-start gap-2.5">
          <LogoMark className="mt-0.5 h-7 w-7 shrink-0 text-zinc-900 dark:text-zinc-50" />
          <div className="space-y-1">
            <p className="text-sm font-semibold tracking-[-0.02em] text-zinc-900 dark:text-zinc-100">
              Activity{" "}
              <span className="font-normal text-zinc-500 dark:text-zinc-400">
                Tracker
              </span>
            </p>
            <p className="max-w-xs text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Continuidad para tus proyectos, cursos y aprendizajes. Retomá
              siempre donde lo dejaste.
            </p>
          </div>
        </div>
        <nav
          aria-label="Navegación del pie"
          className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-zinc-600 dark:text-zinc-400"
        >
          <Suspense
            fallback={
              <span
                aria-hidden="true"
                className="h-5 w-28 rounded bg-black/[0.04] dark:bg-white/[0.06]"
              />
            }
          >
            <SessionNav variant="footer" />
          </Suspense>
        </nav>
      </div>
      <div className="border-t border-black/[0.04] dark:border-white/[0.05]">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-1 px-4 py-4 text-xs text-zinc-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:text-zinc-400">
          <p>© Activity Tracker</p>
          <p>Tus datos son solo tuyos.</p>
        </div>
      </div>
    </footer>
  );
}
