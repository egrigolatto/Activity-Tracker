"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { loginAction, type LoginState } from "./actions";
import { GoogleButton } from "../google-button";

const INITIAL: LoginState = { status: "idle" };

// Avisos post-flujo: lectura client-side de la query para no volver dinámica
// la página (mantiene el prerender bajo cacheComponents).
function AuthNotice() {
  const params = useSearchParams();
  if (params.get("deleted") === "1") {
    return (
      <p
        role="status"
        className="rounded-md border border-green-600/30 bg-green-50 p-3 text-sm text-green-800 dark:bg-green-950/40 dark:text-green-200"
      >
        Tu cuenta y todos tus datos fueron eliminados definitivamente.
      </p>
    );
  }
  if (params.get("reset") === "ok") {
    return (
      <p
        role="status"
        className="rounded-md border border-green-600/30 bg-green-50 p-3 text-sm text-green-800 dark:bg-green-950/40 dark:text-green-200"
      >
        Contraseña actualizada. Las sesiones anteriores quedaron cerradas.
      </p>
    );
  }
  if (params.get("error") === "google") {
    return (
      <p
        role="alert"
        className="rounded-md border border-red-600/30 bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-200"
      >
        No se pudo completar el ingreso con Google. Si ya tenés una cuenta con
        contraseña, iniciá sesión con ella o recuperala desde «¿Olvidaste tu
        contraseña?».
      </p>
    );
  }
  return null;
}

const inputClass =
  "w-full rounded-md border border-black/15 bg-white px-3 py-2 text-sm text-black focus:border-black/40 dark:border-white/15 dark:bg-black dark:text-zinc-50 dark:focus:border-white/40";

export function LoginForm({ googleEnabled }: { googleEnabled: boolean }) {
  const [state, formAction, pending] = useActionState(loginAction, INITIAL);

  return (
    <>
      <Suspense>
        <AuthNotice />
      </Suspense>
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
            defaultValue={state.email}
            aria-invalid={state.status === "error"}
            className={inputClass}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="password" className="block text-sm font-medium">
            Contraseña
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            autoComplete="current-password"
            maxLength={128}
            aria-invalid={state.status === "error"}
            className={inputClass}
          />
        </div>

        {state.status === "error" && state.message && (
          <p role="alert" className="text-sm text-red-600">
            {state.message}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-full bg-black px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
        >
          {pending ? "Entrando…" : "Entrar"}
        </button>

        <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
          ¿No tenés cuenta?{" "}
          <Link href="/register" className="font-medium underline">
            Registrate
          </Link>
        </p>
        <p className="text-center text-sm">
          <Link
            href="/forgot-password"
            className="text-zinc-600 underline dark:text-zinc-400"
          >
            ¿Olvidaste tu contraseña?
          </Link>
        </p>
      </form>

      {googleEnabled && (
        <>
          <div className="flex items-center gap-3 py-1" aria-hidden>
            <span className="h-px flex-1 bg-black/10 dark:bg-white/10" />
            <span className="text-xs text-zinc-500">o</span>
            <span className="h-px flex-1 bg-black/10 dark:bg-white/10" />
          </div>

          <GoogleButton label="Continuar con Google" />
        </>
      )}
    </>
  );
}
