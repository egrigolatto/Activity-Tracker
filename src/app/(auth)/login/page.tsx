import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Iniciar sesión — Activity Tracker",
};

export default function LoginPage() {
  // Con envs de Google ausentes el botón se oculta (evita un flujo muerto).
  const googleEnabled = Boolean(
    process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
  );
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          Iniciar sesión
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {googleEnabled
            ? "Con email y contraseña o con tu cuenta de Google."
            : "Con tu email y contraseña."}
        </p>
      </header>
      <LoginForm googleEnabled={googleEnabled} />
    </main>
  );
}
