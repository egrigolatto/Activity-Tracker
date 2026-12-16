import { expect, test, type Page } from "@playwright/test";
import {
  createTestUser,
  deleteTestUser,
  E2E_PASSWORD,
  lastSessionStatus,
  openIntervalCount,
  resetRateLimits,
  seedActivityForUser,
} from "./db";

// Sonido de fin de fase: presentación pura (no toca la sesión), Web Audio
// sintetizada, disparo único por deadline, desbloqueo en Iniciar/Reanudar y
// preferencia persistida. Probamos con un AudioContext falso inyectado antes
// de cada documento para observar creación/resume y notas programadas.

const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const usersMade: string[] = [];

test.beforeEach(async () => {
  await resetRateLimits();
});

test.afterAll(async () => {
  for (const email of usersMade) await deleteTestUser(email);
});

type AudioProbe = {
  created: number;
  resumed: number;
  oscillators: Array<{ frequency: number; startedAt: number | null }>;
};

async function installAudioProbe(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const probe: {
      created: number;
      resumed: number;
      oscillators: Array<{ frequency: number; startedAt: number | null }>;
    } = {
      created: 0,
      resumed: 0,
      oscillators: [],
    };
    (window as unknown as { __audioProbe: typeof probe }).__audioProbe = probe;

    function FakeParam(this: { value: number }) {
      this.value = 0;
    }
    (
      FakeParam.prototype as unknown as {
        setValueAtTime: (value: number) => void;
        exponentialRampToValueAtTime: (value: number) => void;
      }
    ).setValueAtTime = function (this: { value: number }, value: number) {
      this.value = value;
    };
    FakeParam.prototype.exponentialRampToValueAtTime = function () {};

    function FakeOscillator(this: Record<string, unknown>) {
      this.type = "sine";
      this.frequency = new (
        FakeParam as unknown as new () => {
          value: number;
        }
      )();
    }
    FakeOscillator.prototype.connect = function () {};
    FakeOscillator.prototype.start = function (
      this: { frequency: { value: number } },
      when?: number,
    ) {
      probe.oscillators.push({
        frequency: this.frequency.value,
        startedAt: when ?? null,
      });
    };
    FakeOscillator.prototype.stop = function () {};

    function FakeGain(this: Record<string, unknown>) {
      this.gain = new (
        FakeParam as unknown as new () => {
          value: number;
        }
      )();
    }
    FakeGain.prototype.connect = function () {};

    function FakeAudioContext(this: Record<string, unknown>) {
      this.state = "suspended";
      this.currentTime = 0;
      this.destination = {};
      probe.created += 1;
    }
    FakeAudioContext.prototype.resume = function (this: {
      state: string;
    }): Promise<void> {
      probe.resumed += 1;
      this.state = "running";
      return Promise.resolve();
    };
    FakeAudioContext.prototype.createOscillator = function () {
      return new (FakeOscillator as unknown as new () => unknown)();
    };
    FakeAudioContext.prototype.createGain = function () {
      return new (FakeGain as unknown as new () => unknown)();
    };

    (window as unknown as { AudioContext: unknown }).AudioContext =
      FakeAudioContext;
  });
}

async function readProbe(page: Page): Promise<AudioProbe> {
  return page.evaluate(() => {
    const p = (
      window as unknown as {
        __audioProbe?: {
          created: number;
          resumed: number;
          oscillators: Array<{
            frequency: number;
            startedAt: number | null;
          }>;
        };
      }
    ).__audioProbe;
    return p ?? { created: 0, resumed: 0, oscillators: [] };
  });
}

async function loginWithTimer(
  page: Page,
  activityName: string,
): Promise<{ email: string; userId: string; activityId: string }> {
  const email = `e2e-sound-${stamp()}@example.test`;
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

test.describe("sonido del temporizador", () => {
  test("toggle accesible: encendido por defecto, persistido y apagado no crea contexto de audio", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await installAudioProbe(page);
    const { activityId } = await loginWithTimer(page, "Sonido Toggle");

    await page.goto(`/timer/${activityId}`);
    const toggle = page.getByLabel("Sonido al terminar fase");
    await expect(toggle).toBeChecked();
    await toggle.uncheck();
    await expect(toggle).not.toBeChecked();
    expect(
      await page.evaluate(() => localStorage.getItem("at:timer-sound")),
    ).toBe("0");

    await page.getByRole("radio", { name: "Personalizado" }).check({
      force: true,
    });
    await page.getByLabel("Duración (min)").fill("1");
    await page.getByRole("button", { name: /Iniciar/ }).click();
    await expect(page.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });

    const probe = await readProbe(page);
    expect(probe.created).toBe(0);
    expect(probe.resumed).toBe(0);
    expect(probe.oscillators).toHaveLength(0);

    // La preferencia sobrevive reload/navegación.
    await page.reload({ waitUntil: "load" });
    await expect(page.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByLabel("Sonido al terminar fase")).not.toBeChecked();
  });

  test("personalizado: al cumplirse la duración suena una vez y muestra 'Tiempo cumplido' sin cerrar la sesión", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await installAudioProbe(page);
    const { userId, activityId } = await loginWithTimer(page, "Sonido Custom");
    await page.clock.install();

    await page.goto(`/timer/${activityId}`);
    await page.getByRole("radio", { name: "Personalizado" }).check({
      force: true,
    });
    await page.getByLabel("Duración (min)").fill("1");
    await page.getByRole("button", { name: /Iniciar/ }).click();
    await expect(page.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });

    let probe = await readProbe(page);
    expect(probe.created).toBe(1);
    expect(probe.resumed).toBe(1);

    await page.clock.fastForward(61_000);
    const done = page.getByTestId("custom-time-up");
    await expect(done).toHaveText("Tiempo cumplido");
    await expect(page.getByTestId("timer-clock")).toHaveText("00:00");

    probe = await readProbe(page);
    expect(probe.oscillators.map((o) => o.frequency)).toEqual([
      783.99, 987.77, 1174.66,
    ]);

    // Sigue avanzando el reloj: no repite el chime y no cierra la sesión.
    await page.clock.fastForward(61_000);
    probe = await readProbe(page);
    expect(probe.oscillators).toHaveLength(3);
    await expect(page.getByTestId("timer-active")).toBeVisible();
    expect(await lastSessionStatus(userId)).toBe("running");
    expect(await openIntervalCount(userId)).toBe(1);
  });

  test("pomodoro: chimes distinguibles al terminar concentración y descanso, uno por deadline", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await installAudioProbe(page);
    const { activityId } = await loginWithTimer(page, "Sonido Pomodoro");
    await page.clock.install();

    await page.goto(`/timer/${activityId}`);
    await page.getByLabel("Concentración").fill("1");
    await page.getByLabel("Pausa corta").fill("1");
    await page.getByLabel("Ciclos").fill("2");
    await page.getByRole("button", { name: /Iniciar/ }).click();
    await expect(page.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });

    // Fin de concentración → tono descendente + fase de pausa corta.
    await page.clock.fastForward(61_000);
    await expect(page.getByText("Pausa corta", { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    let probe = await readProbe(page);
    expect(probe.oscillators.map((o) => o.frequency)).toEqual([880, 659.25]);

    // Fin del descanso → tono ascendente + vuelve concentración (ciclo 2).
    await page.clock.fastForward(61_000);
    await expect(
      page.getByText("Concentración 2/2", { exact: true }),
    ).toBeVisible({ timeout: 30_000 });
    probe = await readProbe(page);
    expect(probe.oscillators.map((o) => o.frequency)).toEqual([
      880, 659.25, 659.25, 987.77,
    ]);

    // Un tick extra no duplica el aviso del deadline ya vencido.
    await page.clock.fastForward(1_000);
    probe = await readProbe(page);
    expect(probe.oscillators).toHaveLength(4);
  });

  test("activar el sonido con la corrida ya iniciada desbloquea y suena al vencer", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await installAudioProbe(page);
    const { activityId } = await loginWithTimer(page, "Sonido Mid Session");
    await page.clock.install();

    await page.goto(`/timer/${activityId}`);
    const toggle = page.getByLabel("Sonido al terminar fase");
    await toggle.uncheck();
    await page.getByRole("radio", { name: "Personalizado" }).check({
      force: true,
    });
    await page.getByLabel("Duración (min)").fill("1");
    await page.getByRole("button", { name: /Iniciar/ }).click();
    await expect(page.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });
    let probe = await readProbe(page);
    expect(probe.created).toBe(0); // iniciado en silencio

    await toggle.check();
    probe = await readProbe(page);
    expect(probe.created).toBe(1);
    expect(probe.resumed).toBe(1);

    await page.clock.fastForward(61_000);
    await expect(page.getByTestId("custom-time-up")).toHaveText(
      "Tiempo cumplido",
    );
    probe = await readProbe(page);
    expect(probe.oscillators.map((o) => o.frequency)).toEqual([
      783.99, 987.77, 1174.66,
    ]);
  });

  test("no suena al pausar ni retroactivamente al reabrir con el deadline ya vencido", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await installAudioProbe(page);
    const { userId, activityId } = await loginWithTimer(
      page,
      "Sonido No Retro",
    );
    await page.clock.install();

    // Escenario 1: pausar antes del deadline y dejar pasar el tiempo → sin sonido.
    await page.goto(`/timer/${activityId}`);
    await page.getByRole("radio", { name: "Personalizado" }).check({
      force: true,
    });
    await page.getByLabel("Duración (min)").fill("1");
    await page.getByRole("button", { name: /Iniciar/ }).click();
    await expect(page.getByTestId("timer-active")).toBeVisible({
      timeout: 30_000,
    });
    await page.getByRole("button", { name: "Pausar" }).click();
    await expect(page.getByRole("button", { name: "Reanudar" })).toBeVisible();
    await page.clock.fastForward(10 * 60_000);
    let probe = await readProbe(page);
    expect(probe.oscillators).toHaveLength(0);

    // Escenario 2: reabrir con el deadline del snapshot ya vencido → no suena
    // retroactivamente (y el contexto de audio ni se crea en el montaje).
    await page.getByRole("button", { name: "Reanudar" }).click();
    await expect(page.getByRole("button", { name: "Pausar" })).toBeVisible();
    await page.evaluate(() => {
      const raw = localStorage.getItem("at:timer");
      if (!raw) throw new Error("snapshot ausente");
      const snap = JSON.parse(raw) as {
        deadlineAt: number | null;
        paused: boolean;
        pausedRemaining: number;
      };
      snap.deadlineAt = Date.now() - 1_000;
      snap.paused = false;
      snap.pausedRemaining = 0;
      localStorage.setItem("at:timer", JSON.stringify(snap));
    });
    await page.reload({ waitUntil: "load" });
    await expect(page.getByTestId("custom-time-up")).toHaveText(
      "Tiempo cumplido",
      { timeout: 30_000 },
    );
    probe = await readProbe(page);
    expect(probe.created).toBe(0);
    expect(probe.resumed).toBe(0);
    expect(probe.oscillators).toHaveLength(0);
    expect(await lastSessionStatus(userId)).toBe("running");
  });
});
