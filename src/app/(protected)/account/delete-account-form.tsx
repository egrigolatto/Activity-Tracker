"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { deleteAccountAction, type DeleteAccountActionState } from "./actions";

const INITIAL: DeleteAccountActionState = { status: "idle" };

const inputClass =
  "w-full rounded-md border border-black/15 bg-white px-3 py-2 text-sm text-black focus:border-black/40 dark:border-white/15 dark:bg-black dark:text-zinc-50 dark:focus:border-white/40";

function DeleteButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-full bg-red-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-800 disabled:opacity-60 dark:bg-red-600 dark:hover:bg-red-500"
    >
      {pending ? "Eliminando…" : "Eliminar cuenta definitivamente"}
    </button>
  );
}

export function DeleteAccountForm({
  email,
  hasPassword,
}: {
  email: string;
  hasPassword: boolean;
}) {
  const [state, formAction] = useActionState(deleteAccountAction, INITIAL);

  return (
    <section
      aria-labelledby="delete-account-heading"
      className="space-y-3 border-t border-red-600/20 pt-5 dark:border-red-400/20"
    >
      <div>
        <h2
          id="delete-account-heading"
          className="text-base font-semibold text-red-800 dark:text-red-300"
        >
          Eliminar cuenta
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
          Esta acción es permanente y no se puede deshacer. Se eliminarán tu
          cuenta, actividades, sesiones, historial, enlaces OAuth y tokens MCP.
        </p>
      </div>
      <form action={formAction} className="space-y-3">
        <div className="space-y-1">
          <label
            htmlFor="delete-confirm-email"
            className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
          >
            Confirmá escribiendo tu email
          </label>
          <input
            id="delete-confirm-email"
            name="confirmEmail"
            type="email"
            required
            maxLength={255}
            autoComplete="off"
            placeholder={email}
            className={inputClass}
          />
        </div>
        {hasPassword && (
          <div className="space-y-1">
            <label
              htmlFor="delete-password"
              className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Contraseña actual
            </label>
            <input
              id="delete-password"
              name="password"
              type="password"
              required
              maxLength={128}
              autoComplete="current-password"
              className={inputClass}
            />
          </div>
        )}
        {state.status === "error" && state.message && (
          <p
            role="alert"
            data-testid="delete-account-error"
            className="text-sm text-red-600 dark:text-red-400"
          >
            {state.message}
          </p>
        )}
        <DeleteButton />
      </form>
    </section>
  );
}
