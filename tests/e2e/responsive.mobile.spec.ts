import { expect, test, type Page } from "@playwright/test";
import {
  createTestUser,
  deleteTestUser,
  E2E_PASSWORD,
  resetRateLimits,
  seedActivityForUser,
} from "./db";

// T7.1/T7.2 — responsive (RNF-07): dashboard y temporizador cómodos en
// viewport móvil (proyecto "mobile", Pixel 7).

const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const usersMade: string[] = [];

test.beforeEach(async () => {
  await resetRateLimits();
});

test.afterAll(async () => {
  for (const email of usersMade) await deleteTestUser(email);
});

async function login(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(/account/, { timeout: 30_000 });
}

async function expectNoHorizontalOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow, `scroll horizontal en ${label}`).toBeLessThanOrEqual(1);
}

test.describe("responsive móvil (T7.1)", () => {
  test("header anónimo con entrar/crear cuenta no desborda", async ({
    page,
  }) => {
    await page.goto("/");
    const banner = page.getByRole("banner");
    await expect(
      banner.getByRole("link", { name: "Iniciar sesión", exact: true }),
    ).toBeVisible();
    await expect(
      banner.getByRole("link", { name: "Crear cuenta" }),
    ).toBeVisible();
    await expectNoHorizontalOverflow(page, "landing anónima");
  });

  test("dashboard y temporizador usables sin scroll horizontal", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const email = `e2e-mob-${stamp()}@example.test`;
    usersMade.push(email);
    const userId = await createTestUser(email);
    const activityId = await seedActivityForUser(userId, "Móvil E2E");
    await login(page, email);

    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: "Panel" })).toBeVisible();
    const card = page.getByRole("listitem").filter({ hasText: "Móvil E2E" });
    await expect(card).toBeVisible();
    await expectNoHorizontalOverflow(page, "dashboard");

    await card.getByRole("link", { name: /Trabajar ahora/ }).click();
    await expect(page).toHaveURL(new RegExp(`/timer/${activityId}$`), {
      timeout: 30_000,
    });
    await expectNoHorizontalOverflow(page, "temporizador (inicio)");

    await page.getByRole("button", { name: /Iniciar/ }).click();
    await expect(page.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByTestId("timer-clock")).toBeVisible();
    await expect(page.getByRole("button", { name: "Pausar" })).toBeInViewport();
    await expect(
      page.getByRole("button", { name: "Finalizar" }),
    ).toBeInViewport();
    await expectNoHorizontalOverflow(page, "temporizador (activo)");
  });
});
