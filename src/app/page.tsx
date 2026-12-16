import { Suspense } from "react";
import { LogoMark } from "@/components/logo";
import { HomeCta } from "./home-cta";

export default function HomePage() {
  return (
    <main
      id="main"
      className="relative isolate flex flex-1 flex-col items-center justify-center overflow-hidden px-4 py-16 sm:px-6 sm:py-24"
    >
      <div
        aria-hidden="true"
        className="hero-glow pointer-events-none absolute inset-x-0 top-0 -z-10 h-[460px]"
      />
      <section className="mx-auto flex w-full max-w-2xl flex-col items-center text-center">
        <LogoMark className="h-12 w-12 text-zinc-900 dark:text-zinc-50" />
        <h1 className="mt-7 text-balance text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">
          Activity Tracker
        </h1>
        <p className="mt-4 max-w-xl text-pretty text-base leading-7 text-zinc-600 dark:text-zinc-400">
          Tus proyectos, cursos y aprendizajes en un solo lugar. Descubrí qué
          hace tiempo no tocás, retomá donde lo dejaste y medí tu tiempo real de
          concentración.
        </p>
        <Suspense fallback={null}>
          <HomeCta />
        </Suspense>
        <div className="mt-14 grid w-full max-w-xl grid-cols-1 divide-y divide-black/10 border-y border-black/10 text-sm text-zinc-600 sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-white/10 dark:border-white/10 dark:text-zinc-400">
          <div className="px-3 py-4 sm:text-center">
            <p className="font-medium text-zinc-900 dark:text-zinc-100">
              Foco real
            </p>
            <p className="mt-1 leading-relaxed">
              Pomodoro o duración libre, sin contar pausas.
            </p>
          </div>
          <div className="px-3 py-4 sm:text-center">
            <p className="font-medium text-zinc-900 dark:text-zinc-100">
              Sin perder el hilo
            </p>
            <p className="mt-1 leading-relaxed">
              Comentarios y reconciliación si cerrás la pestaña.
            </p>
          </div>
          <div className="px-3 py-4 sm:text-center">
            <p className="font-medium text-zinc-900 dark:text-zinc-100">
              Tus datos, solo tuyos
            </p>
            <p className="mt-1 leading-relaxed">
              Cada cuenta ve únicamente sus actividades.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
