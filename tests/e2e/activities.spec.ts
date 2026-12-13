import { expect, test, type Page } from "@playwright/test";
import {
  createTestUser,
  deleteTestUser,
  E2E_PASSWORD,
  resetRateLimits,
} from "./db";

const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const emails: string[] = [];

async function loginAs(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(/\/account/, { timeout: 15_000 });
}

test.beforeEach(async () => {
  await resetRateLimits();
});

test.afterAll(async () => {
  for (const email of emails) await deleteTestUser(email);
});

test.describe("actividades CRUD (Fase 3)", () => {
  test("anónimo no entra a /activities (proxy 307)", async ({ page }) => {
    await page.goto("/activities");
    await expect(page).toHaveURL(/\/login/);
  });

  test("ciclo completo: crear → editar → pausar → reanudar → borrar", async ({
    page,
  }) => {
    test.setTimeout(90_000); // ~8 navegaciones completas con PPR
    const email = `e2e-act-${stamp()}@example.test`;
    emails.push(email);
    await createTestUser(email);
    await loginAs(page, email);

    // vacío inicial
    await page.goto("/activities");
    await expect(page.getByText("Todavía no hay actividades")).toBeVisible();

    // alta
    await page.getByRole("link", { name: "Crear la primera" }).click();
    await expect(page).toHaveURL(/\/activities\/new$/);
    const nombreNew = page.locator("#name:visible");
    await expect(nombreNew).toBeVisible();
    await nombreNew.fill("DocuMind");
    await page.locator("#categorySlug:visible").selectOption("proyecto");
    await page
      .locator("#description:visible")
      .fill("pgvector: faltan pruebas de evaluación de resultados");
    await page.getByRole("button", { name: "Crear actividad" }).click();

    const card = page.getByRole("listitem").filter({ hasText: "DocuMind" });
    await expect(card).toBeVisible();
    await expect(card.getByText("Proyecto")).toBeVisible();
    await expect(card.getByText("Activa")).toBeVisible();

    // edición
    await card.getByRole("link", { name: "Editar" }).click();
    await expect(page).toHaveURL(/\/edit$/);
    // bajo PPR pueden coexistir un form montado y uno viejo oculto: el test
    // apunta al input visible real (mismos ids, distinto estado de render).
    const nombreEdit = page.locator("#name:visible");
    await expect(nombreEdit).toBeVisible();
    await nombreEdit.fill("DocuMind v2");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(
      page.getByRole("listitem").filter({ hasText: "DocuMind v2" }),
    ).toBeVisible();

    // pausar → reanudar (máquina de estados visible)
    await page.getByRole("button", { name: "Pausar" }).click();
    await expect(
      page.getByRole("listitem").filter({ hasText: "Pausada" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Reanudar" }).click();
    await expect(
      page.getByRole("listitem").filter({ hasText: "Activa" }),
    ).toBeVisible();

    // borrado en dos pasos
    await page.getByRole("button", { name: "Eliminar" }).click();
    await expect(page.getByText("¿Eliminar «DocuMind v2»")).toBeVisible();
    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(page.getByText("DocuMind v2")).toBeVisible();
    await page.getByRole("button", { name: "Eliminar" }).click();
    await page.getByRole("button", { name: "Sí, eliminar" }).click();
    await expect(page.getByText("Todavía no hay actividades")).toBeVisible();
  });

  test("validación del server: nombre en blanco se rechaza", async ({
    page,
  }) => {
    const email = `e2e-act-${stamp()}@example.test`;
    emails.push(email);
    await createTestUser(email);
    await loginAs(page, email);

    await page.goto("/activities/new");
    // espacios: pasa el `required` del navegador y llega al server (Zod)
    await page.getByLabel("Nombre").fill("   ");
    await page.getByRole("button", { name: "Crear actividad" }).click();
    await expect(page.getByText("El nombre es obligatorio")).toBeVisible();
  });
});
