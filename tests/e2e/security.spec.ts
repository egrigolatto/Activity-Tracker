import { expect, test, type Page } from "@playwright/test";
import {
  createTestUser,
  deleteTestUser,
  E2E_PASSWORD,
  resetRateLimits,
  seedActivityForUser,
  seedCompletedSession,
} from "./db";

// T7.1 — revisión de seguridad (RNF-01..04): headers, aislamiento multiusuario
// y no exposición de credenciales en la sesión.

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

test.describe("seguridad (T7.1)", () => {
  test("headers de seguridad en respuestas del servidor", async ({
    request,
  }) => {
    const res = await request.get("/login");
    expect(res.status()).toBe(200);
    const h = res.headers();
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["permissions-policy"]).toContain("camera=()");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("aislamiento multiusuario: recursos ajenos → 404 sin filtrar datos (RN-15/RF-05)", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const emailA = `e2e-sec-a-${stamp()}@example.test`;
    const emailB = `e2e-sec-b-${stamp()}@example.test`;
    usersMade.push(emailA, emailB);
    const userA = await createTestUser(emailA);
    await createTestUser(emailB);
    const activityA = await seedActivityForUser(userA, "Secreto de A");
    await seedCompletedSession(userA, activityA, {
      startedAt: new Date(Date.now() - 3_600_000).toISOString(),
      durationMin: 25,
      comment: "nota privada de A",
    });

    await login(page, emailB);

    // listados propios no muestran nada de A
    await page.goto("/dashboard");
    await expect(page.getByText("Secreto de A")).toHaveCount(0);
    await page.goto("/activities");
    await expect(page.getByText("Secreto de A")).toHaveCount(0);

    // rutas por id de A → no encontrado (nunca 403), sin filtrar nombre ni
    // comentario. Bajo PPR el shell puede responder 200 antes de resolver el
    // notFound, pero la UI es el 404 propio y no se filtra ningún dato.
    for (const path of [
      `/activities/${activityA}`,
      `/activities/${activityA}/edit`,
      `/timer/${activityA}`,
    ]) {
      const res = await page.goto(path);
      expect(res?.status(), path).not.toBe(403);
      await expect(
        page.getByRole("heading", { name: "Página no encontrada" }),
      ).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText("Secreto de A")).toHaveCount(0);
      await expect(page.getByText("nota privada de A")).toHaveCount(0);
    }

    // la sesión de API no expone el hash de contraseña (RNF-01)
    const sessionRes = await page.request.get("/api/auth/session");
    expect(sessionRes.ok()).toBeTruthy();
    const body = await sessionRes.text();
    expect(body).not.toContain("passwordHash");
    expect(body).not.toContain("password_hash");
    expect(body).toContain(emailB);
  });
});
