import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = {
  title: "Recuperar contraseña — Activity Tracker",
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Recuperar contraseña"
      subtitle="Te enviamos un enlace de un solo uso, válido 30 minutos."
      backHref="/login"
      backLabel="Volver a iniciar sesión"
    >
      <ForgotForm />
    </AuthShell>
  );
}
