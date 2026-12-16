import { expect, test, type Page } from "@playwright/test";
import {
  backdateSessionLastSeen,
  createTestUser,
  deleteTestUser,
  E2E_PASSWORD,
  lastSessionStatus,
  openIntervalCount,
  resetRateLimits,
  seedActivityForUser,
  sessionCount,
} from "./db";

// T5.6 — el corazón de D-05/RN-11 en el navegador: recarga que NO parte el
// foco, ausencia larga que SÍ marca interrupted, doble submit, 2ª pestaña.

const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const usersMade: string[] = [];

test.beforeEach(async () => {
  await resetRateLimits();
});

test.afterAll(async () => {
  for (const email of usersMade) await deleteTestUser(email);
});

async function loginWithTimer(
  page: Page,
  activityName: string,
): Promise<{ email: string; userId: string; activityId: string }> {
  const email = `e2e-timer-${stamp()}@example.test`;
  usersMade.push(email);
  const userId = await createTestUser(email);
  const activityId = await seedActivityForUser(userId, activityName);

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(/account/, { timeout: 30_000 });
  return { email, userId, activityId };
}

test.describe("temporizador (Fase 5, e2e corazón)", () => {
  test("recarga a mitad del foco continúa la corrida; finalizar guarda con comentario", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const { userId, activityId } = await loginWithTimer(page, "Timer E2E");

    await page.goto(`/timer/${activityId}`);
    await page.getByRole("button", { name: /Iniciar/ }).click();
    await expect(page.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });
    expect(await openIntervalCount(userId)).toBe(1);

    // recarga: sigue la MISMA corrida, el intervalo no se partió ni duplicó
    await page.reload({ waitUntil: "load" });
    await expect(page.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });
    expect(await openIntervalCount(userId)).toBe(1);
    expect(await lastSessionStatus(userId)).toBe("running");

    // banner de corrida activa visible en OTRA página protegida
    await page.goto("/dashboard");
    await expect(page.getByTestId("banner-running")).toBeVisible({
      timeout: 30_000,
    });

    // finalizar con comentario
    await page.goto(`/timer/${activityId}`);
    await page.getByRole("button", { name: "Finalizar" }).click();
    await page.getByLabel(/Dónde quedaste/).fill("probando reconcile e2e");
    await page.getByRole("button", { name: "Guardar sesión" }).click();
    await expect(page).toHaveURL(/dashboard/, { timeout: 30_000 });
    expect(await lastSessionStatus(userId)).toBe("completed");
    expect(await openIntervalCount(userId)).toBe(0);
  });

  test("doble clic en Iniciar no crea dos sesiones (RN-11)", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const { userId, activityId } = await loginWithTimer(
      page,
      "Timer Doble Submit",
    );

    await page.goto(`/timer/${activityId}`);
    const start = page.getByRole("button", { name: /Iniciar/ });
    await Promise.all([start.click(), start.click()]);
    await expect(page.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });
    expect(await sessionCount(userId)).toBe(1);
    expect(await openIntervalCount(userId)).toBe(1);
  });

  test("segunda pestaña muestra la corrida existente en vez de iniciar otra", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const { userId, activityId } = await loginWithTimer(
      page,
      "Timer 2ª Pestaña",
    );

    await page.goto(`/timer/${activityId}`);
    await page.getByRole("button", { name: /Iniciar/ }).click();
    await expect(page.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });

    // otra pestaña (mismo contexto = misma cookie) → ve la corrida activa
    const page2 = await page.context().newPage();
    await page2.goto(`/timer/${activityId}`);
    await expect(page2.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });
    // sigue habiendo UNA sola sesión (D-15: sin sincronización, sin duplicado)
    expect(await sessionCount(userId)).toBe(1);
    await page2.close();
  });

  test("ausencia larga → interrupted; confirmar minutos guarda; descarte borra", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const { userId, activityId } = await loginWithTimer(
      page,
      "Timer Reconcile",
    );

    await page.goto(`/timer/${activityId}`);
    await page.getByRole("button", { name: /Iniciar/ }).click();
    await expect(page.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });

    // "pestaña cerrada 2 h": atrasamos la señal de vida y navegamos (reconcile)
    await backdateSessionLastSeen(userId, 120);
    await page.goto(`/timer/${activityId}`);
    const panel = page.getByTestId("interrupted-panel");
    await expect(panel).toBeVisible({ timeout: 30_000 });
    expect(await lastSessionStatus(userId)).toBe("interrupted");

    // en otra página protegida el banner ámbar es visible (interrumpida)
    await page.goto("/dashboard");
    await expect(page.getByTestId("banner-interrupted")).toBeVisible({
      timeout: 30_000,
    });

    // volver y CONFIRMAR con minutos → completed, sigue bloqueando hasta guardar
    await page.goto(`/timer/${activityId}`);
    await expect(panel).toBeVisible({ timeout: 30_000 });
    await page.getByPlaceholder("Comentario (dónde quedaste)").fill("volví");
    await page.getByLabel("Min reales").fill("10");
    await panel.getByRole("button", { name: "Guardar sesión" }).click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    expect(await lastSessionStatus(userId)).toBe("completed");
    expect(await sessionCount(userId)).toBe(1);

    // segundo escenario: iniciar → ausencia → DESCARTAR borra la sesión (D-17)
    await page.getByRole("button", { name: /Iniciar/ }).click();
    await expect(page.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });
    await backdateSessionLastSeen(userId, 120);
    await page.goto(`/timer/${activityId}`);
    await expect(panel).toBeVisible({ timeout: 30_000 });
    await panel.getByRole("button", { name: "Descartar" }).click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    expect(await sessionCount(userId)).toBe(1); // solo la completed anterior
  });

  test("sin snapshot local, el servidor reconstruye la duración personalizada", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const { activityId } = await loginWithTimer(page, "Timer Reconstruir");

    await page.goto(`/timer/${activityId}`);
    await page.getByRole("radio", { name: "Personalizado" }).check({
      force: true,
    });
    await page.getByLabel("Duración (min)").fill("90");
    await page.getByRole("button", { name: /Iniciar/ }).click();
    await expect(page.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });

    // Simula otro navegador/storage limpio: sin snapshot, manda timer_state.
    await page.evaluate(() => localStorage.removeItem("at:timer"));
    await page.reload({ waitUntil: "load" });
    await expect(page.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });
    const clock = await page.getByTestId("timer-clock").textContent();
    expect(clock).toMatch(/^(89|90):\d{2}$/);
  });

  test("ausencia larga + pausar sin recargar interrumpe con crédito topado (D-05)", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const { userId, activityId } = await loginWithTimer(
      page,
      "Timer Ausencia Pausa",
    );

    await page.goto(`/timer/${activityId}`);
    await page.getByRole("button", { name: /Iniciar/ }).click();
    await expect(page.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });
    await backdateSessionLastSeen(userId, 120);
    await page.getByRole("button", { name: "Pausar" }).click();
    await expect(page.getByTestId("interrupted-panel")).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(/Se acreditaron 5 min/)).toBeVisible();
    expect(await lastSessionStatus(userId)).toBe("interrupted");
  });

  test("actividad pausada ofrece reactivarla en el temporizador (RF-26)", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const { activityId } = await loginWithTimer(page, "Timer Reactivar");

    await page.goto("/activities");
    const card = page
      .getByRole("listitem")
      .filter({ hasText: "Timer Reactivar" });
    await card.getByRole("button", { name: "Pausar" }).click();
    await expect(card.getByText("Pausada", { exact: true })).toBeVisible({
      timeout: 30_000,
    });

    await page.goto(`/timer/${activityId}`);
    await expect(page.getByTestId("timer-inactive")).toBeVisible({
      timeout: 30_000,
    });
    await page.getByRole("button", { name: "Reactivar actividad" }).click();
    await expect(page.getByRole("button", { name: /Iniciar/ })).toBeVisible({
      timeout: 30_000,
    });
    await page.getByRole("button", { name: /Iniciar/ }).click();
    await expect(page.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });
  });
});
