import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Equivalente del alias "@/*" de tsconfig para los imports en tests.
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // server-only: no-op en tests (Vite resuelve su condición browser y el
      // módulo real lanza). En el build de Next la guarda sigue activa.
      "server-only": fileURLToPath(
        new URL("./tests/stubs/server-only.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.{ts,tsx}"],
    globals: false,
    // Los integration tests usan Neon real (pooler us-east-1): cada round-trip
    // ~300-600 ms; un caso con tx+relectura pasa cómodo de 5 s sin culparlos.
    testTimeout: 25_000,
    hookTimeout: 25_000,
    setupFiles: [fileURLToPath(new URL("./vitest.setup.ts", import.meta.url))],
    coverage: {
      provider: "v8",
      include: ["src/**"],
      // Política de testing-strategy.md: el núcleo temporal exige el 100 %.
      thresholds: {
        "src/lib/session-time.ts": { branches: 100 },
      },
    },
  },
});
