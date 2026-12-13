"use client";

import { useActionState } from "react";
import Link from "next/link";
import type { ActivityFormState } from "./actions";

export type ActivityFormInitial = {
  id?: string;
  name: string;
  description: string;
  categorySlug: string;
};

// Alta y edición comparten formulario. `action` es la server action del caso
// (create/update); los errores de campo vienen del service (Zod).
export function ActivityForm({
  action,
  initial,
  categories,
  submitLabel,
}: {
  action: (
    previous: ActivityFormState,
    formData: FormData,
  ) => Promise<ActivityFormState>;
  initial: ActivityFormInitial;
  categories: { slug: string; name: string }[];
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, {
    status: "idle",
    fieldErrors: {},
  });

  const errorFor = (field: string) => state.fieldErrors[field]?.[0];

  return (
    <form action={formAction} className="space-y-4">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}

      <div className="space-y-1">
        <label htmlFor="name" className="block text-sm font-medium">
          Nombre
        </label>
        <input
          id="name"
          name="name"
          required
          maxLength={120}
          defaultValue={initial.name}
          aria-invalid={Boolean(errorFor("name"))}
          className="w-full rounded-md border border-black/15 bg-white px-3 py-2 text-sm outline-none focus:border-black/40 dark:border-white/15 dark:bg-black dark:focus:border-white/40"
        />
        {errorFor("name") && (
          <p role="alert" className="text-sm text-red-600">
            {errorFor("name")}
          </p>
        )}
      </div>

      <div className="space-y-1">
        <label htmlFor="categorySlug" className="block text-sm font-medium">
          Categoría
        </label>
        <select
          id="categorySlug"
          name="categorySlug"
          required
          defaultValue={initial.categorySlug}
          className="w-full rounded-md border border-black/15 bg-white px-3 py-2 text-sm outline-none focus:border-black/40 dark:border-white/15 dark:bg-black dark:focus:border-white/40"
        >
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
        {errorFor("categorySlug") && (
          <p role="alert" className="text-sm text-red-600">
            {errorFor("categorySlug")}
          </p>
        )}
      </div>

      <div className="space-y-1">
        <label htmlFor="description" className="block text-sm font-medium">
          Descripción{" "}
          <span className="font-normal text-zinc-500">(opcional)</span>
        </label>
        <textarea
          id="description"
          name="description"
          rows={4}
          maxLength={2000}
          defaultValue={initial.description}
          placeholder="Qué es, dónde quedó el trabajo, próximos pasos…"
          className="w-full resize-y rounded-md border border-black/15 bg-white px-3 py-2 text-sm outline-none focus:border-black/40 dark:border-white/15 dark:bg-black dark:focus:border-white/40"
        />
        {errorFor("description") && (
          <p role="alert" className="text-sm text-red-600">
            {errorFor("description")}
          </p>
        )}
      </div>

      {state.status === "error" && state.message && (
        <p role="alert" className="text-sm text-red-600">
          {state.message}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-full bg-black px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
        >
          {pending ? "Guardando…" : submitLabel}
        </button>
        <Link
          href="/activities"
          className="text-sm text-zinc-600 underline dark:text-zinc-400"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}
