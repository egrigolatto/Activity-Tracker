import { expect, test } from "@playwright/test";
import { bumpSessionVersion, E2E_PASSWORD, resetRateLimits } from "./db";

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
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(
      page.getByText("Cuenta creada", { exact: false }),
    ).toBeVisible();

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();

    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByText(email)).toBeVisible();

    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login/);

    // tras logout, /account ya no es accesible
    await page.goto("/account");
    await expect(page).toHaveURL(/\/login/);
  });

  test("email duplicado se rechaza en el formulario", async ({ page }) => {
    const email = emailFor("dup");

    await page.goto("/register");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(
      page.getByText("Cuenta creada", { exact: false }),
    ).toBeVisible();

    await page.goto("/register");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page.getByText("ya está registrado")).toBeVisible();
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
    await page.getByRole("button", { name: "Crear cuenta" }).click();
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
});
