import { expect, test } from "@playwright/test";

// T2.7/D-24: verificación del wiring de Google OAuth sin credenciales reales
// (el consentimiento de Google no es automatizable headless). Si faltan las
// envs, los tests se skippean.

const googleEnabled = Boolean(
  process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
);

// Skip condicional de todo el archivo si faltan las envs de Google.
test.skip(!googleEnabled, "AUTH_GOOGLE_ID/SECRET no configuradas");

test("Google habilitado en Auth.js", async ({ request }) => {
  const res = await request.get("/api/auth/providers");
  expect(res.ok()).toBeTruthy();
  const providers = await res.json();
  expect(providers.google).toBeDefined();
  expect(providers.credentials).toBeDefined();
});

test("botón inicia el flujo OAuth de Google", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /Continuar con Google/ }).click();
  await page.waitForURL(/accounts\.google\.com/, { timeout: 15_000 });
  expect(page.url()).toContain("accounts.google.com");
});

test("botón de Google presente en login y registro", async ({ page }) => {
  await page.goto("/login");
  await expect(
    page.getByRole("button", { name: /Continuar con Google/ }),
  ).toBeVisible();
  await page.goto("/register");
  await expect(
    page.getByRole("button", { name: /Crear cuenta con Google/ }),
  ).toBeVisible();
});
