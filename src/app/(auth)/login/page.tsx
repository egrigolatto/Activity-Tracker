import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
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
    <AuthShell
      title="Iniciar sesión"
      subtitle={
        googleEnabled
          ? "Con email y contraseña o con tu cuenta de Google."
          : "Con tu email y contraseña."
      }
      backHref="/"
      backLabel="Volver al inicio"
    >
      <LoginForm googleEnabled={googleEnabled} />
    </AuthShell>
  );
}
