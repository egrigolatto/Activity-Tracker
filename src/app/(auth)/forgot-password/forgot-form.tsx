"use client";

import { useActionState } from "react";
import { forgotPasswordAction, type ForgotState } from "./actions";

const INITIAL: ForgotState = { status: "idle" };

const inputClass =
  "w-full rounded-md border border-black/15 bg-white px-3 py-2 text-sm text-black outline-none focus:border-black/40 dark:border-white/15 dark:bg-black dark:text-zinc-50 dark:focus:border-white/40";

export function ForgotForm() {
  const [state, formAction, pending] = useActionState(
    forgotPasswordAction,
    INITIAL,
  );

  if (state.status === "sent") {
    return (
      <p
        role="status"
        className="rounded-md border border-green-600/30 bg-green-50 p-3 text-sm text-green-800 dark:bg-green-950/40 dark:text-green-200"
      >
        {state.message}
      </p>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-1">
        <label htmlFor="email" className="block text-sm font-medium">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          maxLength={255}
          className={inputClass}
        />
        {state.status === "error" && state.message && (
          <p role="alert" className="text-sm text-red-600">
            {state.message}
          </p>
        )}
      </div>
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full bg-black px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
      >
        {pending ? "Enviando…" : "Enviar link de recuperación"}
      </button>
    </form>
  );
}
