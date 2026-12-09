import type { Metadata } from "next";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = {
  title: "Crear cuenta — Activity Tracker",
  description: "Registrá tu cuenta para empezar a seguir tus actividades.",
};

export default function RegisterPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Crear cuenta</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Tus actividades y sesiones quedan aisladas por usuario.
        </p>
      </header>
      <RegisterForm />
    </main>
  );
}
