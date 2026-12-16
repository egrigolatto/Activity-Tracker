import { Suspense } from "react";
import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { DashboardFeed } from "./dashboard-feed";

export const metadata: Metadata = {
  title: "Panel — Activity Tracker",
};

export default function DashboardPage() {
  return (
    <main
      id="main"
      className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14"
    >
      <BackLink href="/account" className="mb-6">
        Volver a mi cuenta
      </BackLink>
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Panel
        </h1>
        <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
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
