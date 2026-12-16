import { expect, test } from "@playwright/test";
import {
  createTestUser,
  deleteTestUser,
  E2E_PASSWORD,
  resetRateLimits,
} from "./db";

// T7.2 — a11y básica (RNF-14): idioma, landmarks, skip link, foco visible y
// formulario de login completamente operable por teclado.

const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const usersMade: string[] = [];

test.beforeEach(async () => {
  await resetRateLimits();
});

test.afterAll(async () => {
  for (const email of usersMade) await deleteTestUser(email);
});

test.describe("accesibilidad básica (T7.2)", () => {
  test("landing: lang es, un h1, main y skip link como primer foco", async ({
    page,
  }) => {
    await page.goto("/");
    expect(await page.locator("html").getAttribute("lang")).toBe("es");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.locator("main#main")).toHaveCount(1);

    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: "Saltar al contenido principal" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#main$/);
  });

  test("login operable solo con teclado (RNF-14)", async ({ page }) => {
    test.setTimeout(90_000);
    const email = `e2e-a11y-${stamp()}@example.test`;
    usersMade.push(email);
    await createTestUser(email);

    await page.goto("/login");
    // 1er Tab: skip link; luego se tabula por el header hasta el formulario
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: "Saltar al contenido principal" }),
    ).toBeFocused();
    for (let i = 0; i < 12; i++) {
      const id = await page.evaluate(() => document.activeElement?.id);
      if (id === "email") break;
      await page.keyboard.press("Tab");
    }
    await expect(page.getByLabel("Email")).toBeFocused();
    await page.keyboard.type(email);
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Contraseña")).toBeFocused();
    await page.keyboard.type(E2E_PASSWORD);
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/account/, { timeout: 30_000 });
    await expect(page.getByText(email)).toBeVisible();
  });

  test("páginas de auth: un h1 y etiquetas asociadas a sus campos", async ({
    page,
  }) => {
    for (const path of ["/login", "/register", "/forgot-password"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      // getByLabel exige asociación label↔control accesible
      await expect(page.getByLabel("Email")).toBeVisible();
    }
    await page.goto("/login");
    await expect(page.getByLabel("Contraseña")).toBeVisible();
  });
});
