import { expect, test } from "@playwright/test";
import {
  createTestUser,
  deleteTestUser,
  E2E_PASSWORD,
  resetRateLimits,
  seedDashboardActivities,
} from "./db";

const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const emails: string[] = [];

test.describe("dashboard (Fase 4, D-18 sin sesiones)", () => {
  test.beforeEach(async () => {
    await resetRateLimits();
  });

  test.afterAll(async () => {
    for (const email of emails) await deleteTestUser(email);
  });

  test("anónimo no entra (proxy)", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });

  test("orden por antigüedad, indicadores por umbral y exclusión de pausadas", async ({
    page,
  }) => {
    const email = `e2e-dash-${stamp()}@example.test`;
    emails.push(email);
    const userId = await createTestUser(email);
    await seedDashboardActivities(userId);

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.waitForURL(/account/, { timeout: 20_000 });

    await page.goto("/dashboard");
    const cards = page.getByRole("listitem");
    await expect(cards).toHaveCount(3, { timeout: 20_000 }); // sin la pausada (RN-06)

    // orden oldest-first: 30d → 10d → 1d (RF-13)
    await expect(cards.nth(0).getByText("Antigua F4")).toBeVisible();
    await expect(cards.nth(2).getByText("Nueva F4")).toBeVisible();

    // chips de nivel por umbrales 7/21 (D-13, RF-17)
    await expect(cards.nth(0).locator('[data-level="red"]')).toBeVisible();
    await expect(cards.nth(1).locator('[data-level="yellow"]')).toBeVisible();
    await expect(cards.nth(2).locator('[data-level="green"]')).toBeVisible();

    // badge "sin sesiones" (RN-D2/RF-15) presente en todas en F4
    await expect(page.getByTestId("sin-sesiones").first()).toBeVisible();
    await expect(page.getByTestId("sin-sesiones")).toHaveCount(3);
  });
});
