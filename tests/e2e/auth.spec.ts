import { expect, test } from "@playwright/test";
import {
  bumpSessionVersion,
  E2E_PASSWORD,
  resetRateLimits,
  seedResetToken,
} from "./db";

const emailFor = (tag: string) =>
  `e2e-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.test`;

test.beforeEach(async () => {
  // comparte 127.0.0.1 con el limiter de login/registro
  await resetRateLimits();
});

test.describe("registro + login + logout (RF-01/02/03)", () => {
  test("flujo feliz completo", async ({ page }) => {
    const email = emailFor("happy");

    await page.goto("/register");
    await page.getByLabel("Nombre").fill("E2E User");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
    await page
      .getByRole("button", { name: "Crear cuenta", exact: true })
      .click();
    await expect(
      page.getByText("Cuenta creada", { exact: false }),
    ).toBeVisible();

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();

    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByText(email)).toBeVisible();

    // copia del JWE antes de logout: debe quedar revocada por sessionVersion
    const cookiesBefore = await page.context().cookies();
    const sessionCookie = cookiesBefore.find(
      (c) => c.name === "authjs.session-token",
    );
    expect(sessionCookie).toBeTruthy();

    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login/);

    // tras logout, /account ya no es accesible
    await page.goto("/account");
    await expect(page).toHaveURL(/\/login/);

    // incluso reinyectando el JWE viejo, el logout lo revocó en el servidor
    await page.context().addCookies([
      {
        name: "authjs.session-token",
        value: sessionCookie!.value,
        url: "http://localhost:3000",
      },
    ]);
    await page.goto("/account");
    await expect(page).toHaveURL(/\/login/, { timeout: 10_000 });
  });

  test("email duplicado se rechaza en el formulario", async ({ page }) => {
    const email = emailFor("dup");

    await page.goto("/register");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
    await page
      .getByRole("button", { name: "Crear cuenta", exact: true })
      .click();
    await expect(
      page.getByText("Cuenta creada", { exact: false }),
    ).toBeVisible();

    await page.goto("/register");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
    await page
      .getByRole("button", { name: "Crear cuenta", exact: true })
      .click();
    await expect(page.getByText("ya está registrado")).toBeVisible();
  });

  test("cookie de sesión corrupta no produce 500 y se trata como anónimo", async ({
    page,
    context,
  }) => {
    await context.addCookies([
      {
        name: "authjs.session-token",
        value: "esto-no-es-un-jwe",
        url: "http://localhost:3000",
      },
    ]);
    const res = await page.goto("/login");
    expect(res?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: "Iniciar sesión" }),
    ).toBeVisible();
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });

  test("credenciales inválidas no autentican", async ({ page }) => {
    const email = emailFor("bad");
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill("cualquierPass1");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(
      page.getByText("Email o contraseña incorrectos"),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe("revocación por sessionVersion (D-22, RF-03)", () => {
  test("subir session_version invalida la cookie vigente", async ({
    page,
    context,
  }) => {
    const email = emailFor("revoke");

    // registrar y entrar
    await page.goto("/register");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
    await page
      .getByRole("button", { name: "Crear cuenta", exact: true })
      .click();
    await expect(
      page.getByText("Cuenta creada", { exact: false }),
    ).toBeVisible();

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/account$/);

    // confirmar la cookie de sesión presente
    const cookies = await context.cookies();
    expect(cookies.some((c) => c.name === "authjs.session-token")).toBeTruthy();

    // simular cambio de contraseña / cierre forzado
    await bumpSessionVersion(email);

    // El proxy deja pasar (token estructuralmente válido), pero el DAL
    // revalida contra BD: no se filtran datos y el cliente redirige a /login
    // (D-22; bajo PPR el redirect del server no mueve la barra — D-28).
    await page.goto("/account");
    await expect(page.getByText(email)).toHaveCount(0);
    await expect(page).toHaveURL(/\/login/, { timeout: 10_000 });
  });

  test("rutas privadas con sesión revocada cierran sesión sin loop (D-28)", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const email = emailFor("revoke-routes");
    await page.goto("/register");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
    await page
      .getByRole("button", { name: "Crear cuenta", exact: true })
      .click();
    await expect(
      page.getByText("Cuenta creada", { exact: false }),
    ).toBeVisible();

    for (const path of ["/dashboard", "/activities", "/activities/new"]) {
      await page.goto("/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
      await page.getByRole("button", { name: "Entrar" }).click();
      await page.waitForURL(/\/account$/);
      await bumpSessionVersion(email);
      await page.goto(path);
      await expect(page).toHaveURL(/\/login/, { timeout: 10_000 });
      await expect(
        page.getByRole("heading", { name: "Iniciar sesión" }),
      ).toBeVisible();
    }
  });
});

test.describe("recuperación de contraseña (RF-04, T2.4)", () => {
  test("link válido: cambia la pass, muestra banner y revoca sesiones", async ({
    page,
  }) => {
    const email = emailFor("reset");
    const nueva = "nuevaPass123";

    // alta previa por UI (también cubre registro again tras el cambio de pass)
    await page.goto("/register");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
    await page
      .getByRole("button", { name: "Crear cuenta", exact: true })
      .click();
    await expect(
      page.getByText("Cuenta creada", { exact: false }),
    ).toBeVisible();

    // pantalla de forgot → mensaje genérico (no revela existencia). OJO: esto
    // invalida tokens pendientes del usuario, así que el seed del link DEBE ir
    // después (un solo link vivo por cuenta — comportamiento correcto del servicio).
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: /Enviar link/ }).click();
    await expect(page.getByText(/registrado, recibiste/)).toBeVisible();

    // token "enviado" por el harness
    const token = await seedResetToken(email);

    // usar el link
    await page.goto(`/reset-password/${token}`);
    await page.getByLabel("Nueva contraseña").fill(nueva);
    await page.getByRole("button", { name: "Guardar contraseña" }).click();

    // → /login con banner de éxito
    await expect(page).toHaveURL(/\/login\?reset=ok|\/login/, {
      timeout: 10_000,
    });
    await expect(
      page.getByText("Contraseña actualizada", { exact: false }),
    ).toBeVisible();

    // la pass vieja ya no autentica
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByText("incorrectos")).toBeVisible();

    // la nueva sí (el form se vacía tras intento fallido — acción sobre
    // página estática; se rellenan ambos campos)
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill(nueva);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/account/, { timeout: 10_000 });
  });

  test("token inválido no cambia nada", async ({ page }) => {
    await page.goto("/reset-password/token-falso-xyz");
    await page.getByLabel("Nueva contraseña").fill("cualquiera123");
    await page.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(
      page.getByText("no es válido o venció", { exact: false }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/reset-password\//);
  });
});
