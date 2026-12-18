import { expect, test } from "@playwright/test";
import { E2E_PASSWORD, resetRateLimits } from "./db";

const emailFor = (tag: string) =>
  `e2e-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.test`;

test.beforeEach(async () => {
  await resetRateLimits();
});

async function registerAndLogin(
  page: import("@playwright/test").Page,
  email: string,
  name?: string,
) {
  await page.goto("/register");
  if (name) await page.getByLabel("Nombre").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await expect(page.getByText("Cuenta creada", { exact: false })).toBeVisible();

  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/account$/);
}

test.describe("gestión de cuenta (T7.7)", () => {
  test("editar nombre y persistirlo tras recargar", async ({ page }) => {
    const email = emailFor("profile");
    await registerAndLogin(page, email, "Nombre Inicial");

    const nameInput = page.locator("#account-name");
    await expect(nameInput).toHaveValue("Nombre Inicial");
    await nameInput.fill("Nombre Editado");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Datos actualizados.")).toBeVisible();

    await page.reload();
    await expect(page.locator("#account-name")).toHaveValue("Nombre Editado");
  });

  test("eliminar cuenta exige confirmación y borra el acceso", async ({
    page,
  }) => {
    const email = emailFor("delete");
    await registerAndLogin(page, email, "Usuario a borrar");

    // email de confirmación incorrecto
    await page.locator("#delete-confirm-email").fill("otro@example.test");
    await page.locator("#delete-password").fill(E2E_PASSWORD);
    await page
      .getByRole("button", { name: "Eliminar cuenta definitivamente" })
      .click();
    await expect(page.getByTestId("delete-account-error")).toContainText(
      "no coincide",
    );
    await expect(page).toHaveURL(/\/account$/);

    // contraseña incorrecta
    await page.locator("#delete-confirm-email").fill(email);
    await page.locator("#delete-password").fill("incorrecta123");
    await page
      .getByRole("button", { name: "Eliminar cuenta definitivamente" })
      .click();
    await expect(page.getByTestId("delete-account-error")).toContainText(
      "no es correcta",
    );

    // confirmación correcta → signOut + aviso en login
    await page.locator("#delete-confirm-email").fill(email);
    await page.locator("#delete-password").fill(E2E_PASSWORD);
    await page
      .getByRole("button", { name: "Eliminar cuenta definitivamente" })
      .click();
    await expect(page).toHaveURL(/\/login\?deleted=1/, { timeout: 10_000 });
    await expect(
      page.getByText("eliminados definitivamente", { exact: false }),
    ).toBeVisible();

    // la cuenta ya no existe: las credenciales no autentican
    await page.locator("#email").fill(email);
    await page.locator("#password").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(
      page.getByText("Email o contraseña incorrectos"),
    ).toBeVisible();
  });
});
