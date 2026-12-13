import { Suspense } from "react";
import type { Metadata } from "next";
import { DashboardFeed } from "./dashboard-feed";

export const metadata: Metadata = {
  title: "Panel — Activity Tracker",
};

export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Panel</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Qué hace tiempo que no tocás. Ordenado por antigüedad.
        </p>
      </header>
      <Suspense
        fallback={
          <p className="text-sm text-zinc-500" role="status">
            Cargando panel…
          </p>
        }
      >
        <DashboardFeed />
      </Suspense>
    </main>
  );
}
