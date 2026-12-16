import { expect, test, type Page } from "@playwright/test";
import {
  createTestUser,
  deleteTestUser,
  E2E_PASSWORD,
  resetRateLimits,
  seedActivityForUser,
  seedCompletedSession,
  sessionCount,
} from "./db";

// T6.3 — e2e "retomar con contexto" (RF-29..32): detalle con métricas
// derivadas, historial, edición de comentario y borrado con recálculo.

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

function isoDaysAgo(days: number): string {
  // 1 h de margen: con la duración sumada, el fin queda > `days` días atrás y
  // el piso de días no baila por minutos/skew.
  return new Date(Date.now() - days * 86_400_000 - 3_600_000).toISOString();
}

test.describe("detalle e historial (Fase 6)", () => {
  test("retomar con contexto: métricas, editar comentario y borrar recalcula", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const email = `e2e-hist-${stamp()}@example.test`;
    usersMade.push(email);
    const userId = await createTestUser(email);
    const activityId = await seedActivityForUser(userId, "Historial E2E");
    await seedCompletedSession(userId, activityId, {
      startedAt: isoDaysAgo(10),
      durationMin: 25,
      comment: "contexto viejo",
    });
    await seedCompletedSession(userId, activityId, {
      startedAt: isoDaysAgo(2),
      durationMin: 40,
      comment: "retomar pgvector",
    });

    await login(page, email);

    // navegación real desde la lista de actividades
    await page.goto("/activities");
    await page.getByRole("link", { name: "Historial E2E" }).click();
    await expect(page).toHaveURL(new RegExp(`/activities/${activityId}$`), {
      timeout: 30_000,
    });
    await expect(page.getByTestId("detail-name")).toContainText(
      "Historial E2E",
    );
    await expect(page.getByTestId("detail-count")).toHaveText("2");
    await expect(page.getByTestId("detail-total")).toHaveText("1 h 5 min");
    await expect(page.getByTestId("detail-days")).toHaveText("hace 2 días");

    const items = page.getByTestId("history-item");
    await expect(items).toHaveCount(2);
    // orden cronológico inverso: la más reciente primero
    await expect(items.nth(0)).toContainText("retomar pgvector");
    await expect(items.nth(0)).toContainText("40 min");
    await expect(items.nth(1)).toContainText("contexto viejo");
    await expect(items.nth(1)).toContainText("25 min");

    // editar comentario de la sesión más reciente
    await items
      .nth(0)
      .getByRole("button", { name: "Editar comentario" })
      .click();
    const textarea = items.nth(0).getByLabel("Comentario");
    await expect(textarea).toHaveValue("retomar pgvector");
    await textarea.fill("contexto actualizado");
    await items
      .nth(0)
      .getByRole("button", { name: "Guardar comentario" })
      .click();
    // esperar a que la edición cierre de verdad (el textarea contiene el
    // draft y no prueba persistencia): recién ahí el comentario renderizado
    // viene del servidor y es seguro recargar.
    await expect(
      items.nth(0).getByRole("button", { name: "Guardar comentario" }),
    ).toBeHidden({ timeout: 15_000 });
    await expect(items.nth(0).getByTestId("session-comment")).toHaveText(
      "contexto actualizado",
    );
    // persiste tras recargar
    await page.reload();
    await expect(page.getByTestId("history-item").nth(0)).toContainText(
      "contexto actualizado",
    );

    // eliminar la más reciente con confirmación → derivados recalculados
    const first = page.getByTestId("history-item").nth(0);
    await first.getByRole("button", { name: "Eliminar" }).click();
    await expect(first).toContainText("¿Eliminar esta sesión?");
    await first.getByRole("button", { name: "Sí, eliminar" }).click();
    await expect(page.getByTestId("history-item")).toHaveCount(1, {
      timeout: 30_000,
    });
    await expect(page.getByTestId("detail-count")).toHaveText("1");
    await expect(page.getByTestId("detail-total")).toHaveText("25 min");
    await expect(page.getByTestId("detail-days")).toHaveText("hace 10 días");
    await expect(page.getByTestId("history-item").nth(0)).toContainText(
      "contexto viejo",
    );

    // la confirmación de borrado de la actividad muestra el conteo real (RF-10)
    await page.goto("/activities");
    const card = page
      .getByRole("listitem")
      .filter({ hasText: "Historial E2E" });
    await card.getByRole("button", { name: "Eliminar" }).click();
    await expect(card).toContainText(/y sus 1 sesiones/);
    await card.getByRole("button", { name: "Cancelar" }).click();
  });

  test("sesión real desde el temporizador aparece en el detalle con su comentario", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const email = `e2e-hist-${stamp()}@example.test`;
    usersMade.push(email);
    const userId = await createTestUser(email);
    const activityId = await seedActivityForUser(userId, "Retomar E2E");
    await login(page, email);

    await page.goto(`/timer/${activityId}`);
    await page.getByRole("button", { name: /Iniciar/ }).click();
    await expect(page.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });
    await page.getByRole("button", { name: "Finalizar" }).click();
    await page.getByLabel(/Dónde quedaste/).fill("volver a probar evaluación");
    await page.getByRole("button", { name: "Guardar sesión" }).click();
    await expect(page).toHaveURL(/dashboard/, { timeout: 30_000 });

    // desde el panel, el nombre de la actividad lleva al detalle
    await page.getByRole("link", { name: "Retomar E2E" }).click();
    await expect(page).toHaveURL(new RegExp(`/activities/${activityId}$`), {
      timeout: 30_000,
    });
    await expect(page.getByTestId("detail-count")).toHaveText("1");
    await expect(page.getByTestId("detail-total")).not.toHaveText("—");
    const item = page.getByTestId("history-item").first();
    await expect(item).toBeVisible();
    await expect(item).toContainText("volver a probar evaluación");
    expect(await sessionCount(userId)).toBe(1);
  });

  test("anónimo no entra al detalle (proxy 307)", async ({ page }) => {
    await page.goto("/activities/00000000-0000-0000-0000-000000000000");
    await expect(page).toHaveURL(/\/login/);
  });
});
