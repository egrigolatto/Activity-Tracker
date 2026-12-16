import { Suspense } from "react";
import Link from "next/link";
import { LogoMark } from "./logo";
import { SessionNav } from "./session-nav";

// Header global. La marca es estática; la navegación depende de la sesión
// (SessionNav) y va tras <Suspense> para mantener el shell prerenderizado.
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-black/[0.06] bg-[#f6f6f4]/85 backdrop-blur-md dark:border-white/[0.07] dark:bg-[#09090b]/85">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          href="/"
          aria-label="Activity Tracker — inicio"
          className="flex shrink-0 items-center gap-2.5 rounded-lg text-zinc-900 dark:text-zinc-50"
        >
          <LogoMark className="h-8 w-8" />
          <span className="hidden text-[15px] font-semibold tracking-[-0.02em] sm:inline">
            Activity{" "}
            <span className="font-normal text-zinc-500 dark:text-zinc-400">
              Tracker
            </span>
          </span>
        </Link>
        <nav
          aria-label="Navegación principal"
          className="flex items-center gap-0.5 sm:gap-1"
        >
          <Suspense
            fallback={
              <span
                aria-hidden="true"
                className="h-7 w-32 rounded-full bg-black/[0.04] sm:w-40 dark:bg-white/[0.06]"
              />
            }
          >
            <SessionNav variant="header" />
          </Suspense>
        </nav>
      </div>
    </header>
  );
}
