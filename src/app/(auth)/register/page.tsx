import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = {
  title: "Crear cuenta — Activity Tracker",
  description: "Registrá tu cuenta para empezar a seguir tus actividades.",
};

export default function RegisterPage() {
  const googleEnabled = Boolean(
    process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
  );
  return (
    <AuthShell
      title="Crear cuenta"
      subtitle="Tus actividades y sesiones quedan aisladas por usuario."
      backHref="/login"
      backLabel="Volver a iniciar sesión"
    >
      <RegisterForm googleEnabled={googleEnabled} />
    </AuthShell>
  );
}
