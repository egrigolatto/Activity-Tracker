import { expect, test } from "@playwright/test";

// Smoke responsive del formulario de login (RNF-07). Corre en el proyecto
// "mobile" (Pixel 7) vía playwright.config.ts.
test("login usable en viewport móvil", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();

  // el campo debe quedar dentro del viewport (sin scroll horizontal)
  const box = await page.getByLabel("Email").boundingBox();
  const vp = page.viewportSize();
  expect(box && vp ? box.x + box.width <= vp.width + 1 : false).toBe(true);
});
