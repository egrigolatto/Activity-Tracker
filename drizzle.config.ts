import { defineConfig } from "drizzle-kit";

// Carga .env.local (o .env) con el loader nativo de Node ≥21; en CI/producción
// las variables ya vienen del entorno.
for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
    break;
  } catch {
    // archivo inexistente: intentar el siguiente
  }
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
});
