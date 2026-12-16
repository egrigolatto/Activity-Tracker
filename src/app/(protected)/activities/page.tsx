import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { ActivityList } from "./activity-list";

export const metadata: Metadata = {
  title: "Mis actividades — Activity Tracker",
};

// Patrón D-28: shell estático; la lista (sesión + BD) detrás de <Suspense>.
export default function ActivitiesPage() {
  return (
    <main
      id="main"
      className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14"
    >
      <BackLink href="/dashboard" className="mb-6">
        Volver al panel
      </BackLink>
      <header className="mb-8 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Mis actividades
          </h1>
          <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
            Proyectos, cursos y aprendizajes que querés sostener.
          </p>
        </div>
        <Link
          href="/activities/new"
          className="rounded-full bg-black px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
        >
          + Nueva
        </Link>
      </header>
      <Suspense
        fallback={
          <p className="text-sm text-zinc-500" role="status">
            Cargando actividades…
          </p>
        }
      >
        <ActivityList />
      </Suspense>
    </main>
  );
}
