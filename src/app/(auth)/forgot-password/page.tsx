import type { Metadata } from "next";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = {
  title: "Recuperar contraseña — Activity Tracker",
};

export default function ForgotPasswordPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          Recuperar contraseña
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Te enviamos un enlace de un solo uso, válido 30 minutos.
        </p>
      </header>
      <ForgotForm />
    </main>
  );
}
