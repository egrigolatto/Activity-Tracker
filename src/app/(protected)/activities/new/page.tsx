import { Suspense } from "react";
import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { NewActivityForm } from "./new-activity-form";

export const metadata: Metadata = {
  title: "Nueva actividad — Activity Tracker",
};

export default function NewActivityPage() {
  return (
    <main
      id="main"
      className="mx-auto w-full max-w-lg px-4 py-10 sm:px-6 sm:py-14"
    >
      <BackLink href="/activities" className="mb-6">
        Volver a mis actividades
      </BackLink>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight sm:text-3xl">
        Nueva actividad
      </h1>
      <div className="rounded-2xl border border-black/[0.08] bg-white/85 p-6 shadow-sm backdrop-blur-sm sm:p-8 dark:border-white/10 dark:bg-zinc-900/70">
        <Suspense
          fallback={
            <p className="text-sm text-zinc-500" role="status">
              Preparando formulario…
            </p>
          }
        >
          <NewActivityForm />
        </Suspense>
      </div>
    </main>
  );
}
