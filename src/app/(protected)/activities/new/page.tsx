import { Suspense } from "react";
import type { Metadata } from "next";
import { NewActivityForm } from "./new-activity-form";

export const metadata: Metadata = {
  title: "Nueva actividad — Activity Tracker",
};

export default function NewActivityPage() {
  return (
    <main className="mx-auto w-full max-w-lg px-4 py-10">
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">
        Nueva actividad
      </h1>
      <Suspense
        fallback={
          <p className="text-sm text-zinc-500" role="status">
            Preparando formulario…
          </p>
        }
      >
        <NewActivityForm />
      </Suspense>
    </main>
  );
}
