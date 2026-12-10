"use client";

import { useActionState } from "react";
import Link from "next/link";
import { registerAction, type RegisterState } from "./actions";
import { GoogleButton } from "../google-button";

const INITIAL_STATE: RegisterState = { status: "idle", fieldErrors: {} };

const inputClass =
  "w-full rounded-md border border-black/15 bg-white px-3 py-2 text-sm text-black outline-none focus:border-black/40 dark:border-white/15 dark:bg-black dark:text-zinc-50 dark:focus:border-white/40";

function Field({
  id,
  label,
  errors,
  children,
}: {
  id: string;
  label: string;
  errors?: string[];
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {children}
      {errors?.map((error) => (
        <p key={error} role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ))}
    </div>
  );
}

export function RegisterForm({ googleEnabled }: { googleEnabled: boolean }) {
  const [state, formAction, pending] = useActionState(
    registerAction,
    INITIAL_STATE,
  );

  if (state.status === "success") {
    return (
      <p
        role="status"
        className="rounded-md border border-green-600/30 bg-green-50 p-3 text-sm text-green-800 dark:bg-green-950/40 dark:text-green-200"
      >
        ✓ Cuenta creada. Ya podés{" "}
        <Link href="/login" className="font-medium underline">
          iniciar sesión
        </Link>
        .
      </p>
    );
  }

  const { fieldErrors } = state;

  return (
    <>
      <form action={formAction} className="space-y-4">
        <Field id="name" label="Nombre (opcional)" errors={fieldErrors.name}>
          <input
            id="name"
            name="name"
            type="text"
            autoComplete="name"
            maxLength={80}
            className={inputClass}
          />
        </Field>
        <Field id="email" label="Email" errors={fieldErrors.email}>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            maxLength={255}
            defaultValue={state.email}
            aria-invalid={Boolean(fieldErrors.email)}
            className={inputClass}
          />
        </Field>
        <Field id="password" label="Contraseña" errors={fieldErrors.password}>
          <input
            id="password"
            name="password"
            type="password"
            required
            autoComplete="new-password"
            minLength={10}
            maxLength={128}
            aria-invalid={Boolean(fieldErrors.password)}
            className={inputClass}
          />
        </Field>
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-full bg-black px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
        >
          {pending ? "Creando cuenta…" : "Crear cuenta"}
        </button>

        {state.status === "error" && state.message && (
          <p role="alert" className="text-center text-sm text-red-600">
            {state.message}
          </p>
        )}
      </form>
      {googleEnabled && (
        <>
          <div className="flex items-center gap-3 py-1" aria-hidden>
            <span className="h-px flex-1 bg-black/10 dark:bg-white/10" />
            <span className="text-xs text-zinc-500">o</span>
            <span className="h-px flex-1 bg-black/10 dark:bg-white/10" />
          </div>
          <GoogleButton label="Crear cuenta con Google" />
        </>
      )}
    </>
  );
}
