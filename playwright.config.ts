import { defineConfig, devices } from "@playwright/test";

try {
  process.loadEnvFile(".env.local");
} catch {
  // CI puede inyectar las vars directo
}

// Puerto 3000 y host `localhost`: coincide con el AUTH_URL de dev en
// .env.local. IMPORTANTE: Auth.js usa AUTH_URL como override del host, así
// que la base del e2e DEBE batir con él o los redirects caen a otro puerto.
const PORT = 3000;
const BASE = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  globalSetup: "./tests/e2e/global-setup.ts",
  globalTeardown: "./tests/e2e/global-teardown.ts",
  use: {
    baseURL: BASE,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: /.*\.mobile\.spec\.ts/,
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
      testMatch: /.*\.mobile\.spec\.ts/,
    },
  ],
  webServer: {
    // build + start: misma forma de runtime que Vercel (proxy/PPR incluidos).
    // AUTH_URL fijado explícito para no depender del valor de .env.local.
    command: `pnpm build && pnpm start -p ${PORT}`,
    env: { AUTH_URL: BASE },
    url: BASE,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
