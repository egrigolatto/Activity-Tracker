"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { updateProfileAction, type ProfileActionState } from "./actions";

const INITIAL: ProfileActionState = { status: "idle" };

const inputClass =
  "w-full rounded-md border border-black/15 bg-white px-3 py-2 text-sm text-black focus:border-black/40 dark:border-white/15 dark:bg-black dark:text-zinc-50 dark:focus:border-white/40";

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
    >
      {pending ? "Guardando…" : "Guardar cambios"}
    </button>
  );
}

export function ProfileForm({ initialName }: { initialName: string | null }) {
  const [state, formAction] = useActionState(updateProfileAction, INITIAL);

  return (
    <form action={formAction} className="space-y-3">
      <div className="space-y-1">
        <label
          htmlFor="account-name"
          className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
        >
          Nombre
        </label>
        <input
          id="account-name"
          name="name"
          type="text"
          maxLength={80}
          autoComplete="name"
          defaultValue={initialName ?? ""}
          placeholder="Tu nombre"
          className={inputClass}
        />
        <p className="text-xs text-zinc-500">
          Podés dejarlo vacío para quitar el nombre visible.
        </p>
      </div>
      {state.status === "error" && state.message && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {state.message}
        </p>
      )}
      {state.status === "success" && state.message && (
        <p role="status" className="text-sm text-green-700 dark:text-green-400">
          {state.message}
        </p>
      )}
      <SaveButton />
    </form>
  );
}
