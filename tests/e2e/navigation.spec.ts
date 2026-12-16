import { expect, test, type Page } from "@playwright/test";
import {
  createTestUser,
  deleteTestUser,
  E2E_PASSWORD,
  resetRateLimits,
  seedActivityForUser,
} from "./db";

// Chrome global (header con logo/nav, footer) y navegación de retorno en cada
// página: el usuario siempre tiene un camino explícito hacia atrás.
const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const emails: string[] = [];

test.beforeEach(async () => {
  await resetRateLimits();
});

test.afterAll(async () => {
  for (const email of emails) await deleteTestUser(email);
});

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(/account/, { timeout: 30_000 });
}

test.describe("navegación y chrome del sitio (T7.2)", () => {
  test("header con logo y nav, footer, y retorno en páginas de auth", async ({
    page,
  }) => {
    await page.goto("/");
    const banner = page.getByRole("banner");
    await expect(
      banner.getByRole("link", { name: "Activity Tracker — inicio" }),
    ).toBeVisible();
    await expect(
      banner.getByRole("navigation", { name: "Navegación principal" }),
    ).toBeVisible();
    // sin sesión NO se ofrecen enlaces privados (ni en header ni en footer)
    await expect(
      banner.getByRole("link", { name: "Iniciar sesión", exact: true }),
    ).toBeVisible();
    await expect(
      banner.getByRole("link", { name: "Panel", exact: true }),
    ).toHaveCount(0);
    await expect(
      banner.getByRole("link", { name: "Actividades", exact: true }),
    ).toHaveCount(0);
    await expect(
      banner.getByRole("link", { name: "Cuenta", exact: true }),
    ).toHaveCount(0);
    const footer = page.getByRole("contentinfo");
    await expect(footer).toBeVisible();
    await expect(
      footer.getByRole("link", { name: "Panel", exact: true }),
    ).toHaveCount(0);
    await expect(
      footer.getByRole("link", { name: "Crear cuenta" }),
    ).toBeVisible();

    await page.goto("/login");
    const back = page.getByRole("link", { name: "Volver al inicio" });
    await expect(back).toHaveAttribute("href", "/");
    await back.click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto("/register");
    await expect(
      page.getByRole("link", { name: "Volver a iniciar sesión" }),
    ).toHaveAttribute("href", "/login");
    await page.goto("/forgot-password");
    await expect(
      page.getByRole("link", { name: "Volver a iniciar sesión" }),
    ).toHaveAttribute("href", "/login");
  });

  test("landing: CTAs de auth en el contenido solo para anónimos", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const main = page.locator("main#main");

    await page.goto("/");
    await expect(
      main.getByRole("link", { name: "Iniciar sesión", exact: true }),
    ).toBeVisible();
    await expect(
      main.getByRole("link", { name: "Crear cuenta", exact: true }),
    ).toBeVisible();

    const email = `e2e-home-${stamp()}@example.test`;
    emails.push(email);
    await createTestUser(email);
    await login(page, email);

    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Activity Tracker", exact: true }),
    ).toBeVisible();
    await expect(
      main.getByRole("link", { name: "Iniciar sesión", exact: true }),
    ).toHaveCount(0);
    await expect(
      main.getByRole("link", { name: "Crear cuenta", exact: true }),
    ).toHaveCount(0);
    // El header sigue mostrando la navegación privada de la sesión activa.
    await expect(
      page
        .getByRole("banner")
        .getByRole("link", { name: "Panel", exact: true }),
    ).toBeVisible();
  });

  test("cada página interna tiene retorno a su padre lógico", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const email = `e2e-nav-${stamp()}@example.test`;
    emails.push(email);
    const userId = await createTestUser(email);
    const activityId = await seedActivityForUser(userId, "Navegación E2E");
    await login(page, email);

    await page.goto("/account");
    await expect(
      page.getByRole("link", { name: "Volver al inicio" }),
    ).toHaveAttribute("href", "/");

    await page.goto("/dashboard");
    await expect(
      page.getByRole("link", { name: "Volver a mi cuenta" }),
    ).toHaveAttribute("href", "/account");
    const nav = page
      .getByRole("banner")
      .getByRole("navigation", { name: "Navegación principal" });
    await expect(
      nav.getByRole("link", { name: "Panel", exact: true }),
    ).toBeVisible();
    await expect(
      nav.getByRole("link", { name: "Actividades", exact: true }),
    ).toBeVisible();
    await expect(
      nav.getByRole("link", { name: "Cuenta", exact: true }),
    ).toBeVisible();
    await expect(
      nav.getByRole("link", { name: "Iniciar sesión", exact: true }),
    ).toHaveCount(0);
    await expect(
      page
        .getByRole("contentinfo")
        .getByRole("link", { name: "Actividades", exact: true }),
    ).toBeVisible();

    await page.goto("/activities");
    await expect(
      page.getByRole("link", { name: "Volver al panel" }),
    ).toHaveAttribute("href", "/dashboard");

    await page.goto("/activities/new");
    await expect(
      page.getByRole("link", { name: "Volver a mis actividades" }),
    ).toHaveAttribute("href", "/activities");

    await page.goto(`/activities/${activityId}`);
    await expect(
      page.getByRole("link", { name: "Volver a mis actividades" }),
    ).toHaveAttribute("href", "/activities");

    await page.goto(`/activities/${activityId}/edit`);
    const backToDetail = page.getByRole("link", { name: "Volver al detalle" });
    await expect(backToDetail).toHaveAttribute(
      "href",
      `/activities/${activityId}`,
    );
    // navegación real de retorno
    await backToDetail.click();
    await expect(page).toHaveURL(new RegExp(`/activities/${activityId}$`), {
      timeout: 30_000,
    });

    await page.goto(`/timer/${activityId}`);
    await expect(
      page.getByRole("link", { name: "Volver a la actividad" }),
    ).toHaveAttribute("href", `/activities/${activityId}`);
  });
});
