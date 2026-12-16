import { afterEach, describe, expect, it, vi } from "vitest";
import { isConsoleEmail, sendEmail } from "@/server/email";

// El adaptador de email no debe pedir acceso a red en tests de unidad.

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("adaptador de email (Resend, D-09/P-01)", () => {
  it("sin API key → modo consola, nunca fetch", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(isConsoleEmail()).toBe(true);
    await sendEmail({ to: "a@b.c", subject: "s", html: "h" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("con API key → POST a Resend con auth, from y payload", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_123");
    vi.stubEnv("EMAIL_FROM", "AT <mail@dominio.dev>");
    const fetchMock = vi.fn(
      async (..._args: [url: string, init: RequestInit]) =>
        new Response("{}", { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await sendEmail({
      to: "user@example.test",
      subject: "Asunto",
      html: "<p>hola</p>",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, rawInit] = fetchMock.mock.calls[0]!;
    const init = rawInit as RequestInit & {
      headers: Record<string, string>;
    };
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer re_test_123");
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({
      from: "AT <mail@dominio.dev>",
      to: ["user@example.test"],
      subject: "Asunto",
    });
  });

  it("en producción nunca usa consola con el token y sin API key lanza", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("EMAIL_ADAPTER", "console");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(isConsoleEmail()).toBe(false);
    await expect(
      sendEmail({ to: "a@b.c", subject: "s", html: "token-secreto" }),
    ).rejects.toThrow(/RESEND_API_KEY/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("respuesta de error → lanza sin filtrar la API key", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_123");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("quota exceeded", { status: 429 })),
    );
    await expect(
      sendEmail({ to: "a@b.c", subject: "s", html: "h" }),
    ).rejects.toThrow(/Resend respondió 429/);
  });
});
