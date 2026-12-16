import "server-only";

// Adaptador de email (D-09/P-01: Resend). Sin SDK: la API de Resend es un
// POST único y el brief pide no sumar dependencias innecesarias.
// Modo consola (EMAIL_ADAPTER=console o sin RESEND_API_KEY): imprime el
// mensaje SIN llamar a la red — para desarrollo local y tests.

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
};

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const DEFAULT_FROM = "Activity Tracker <onboarding@resend.dev>";

export function isConsoleEmail(): boolean {
  // En producción NUNCA se loguea el HTML (contiene el token de reset).
  if (process.env.NODE_ENV === "production") return false;
  return process.env.EMAIL_ADAPTER === "console" || !process.env.RESEND_API_KEY;
}

export async function sendEmail(message: EmailMessage): Promise<void> {
  if (isConsoleEmail()) {
    console.info(
      `[email:console] ${message.subject} → ${message.to}\n${message.html}`,
    );
    return;
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error("RESEND_API_KEY no configurada en producción");

  const res = await fetch(RESEND_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? DEFAULT_FROM,
      to: [message.to],
      subject: message.subject,
      html: message.html,
    }),
  });

  if (!res.ok) {
    // No propagar el cuerpo al usuario; sí al log del servidor (sin API key).
    const detail = (await res.text()).slice(0, 300);
    throw new Error(`Resend respondió ${res.status}: ${detail}`);
  }
}
