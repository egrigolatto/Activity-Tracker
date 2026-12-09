// Carga .env.local / .env para los tests de desarrollo (equivale al
// loadEnvFile de drizzle.config.ts). En CI sin archivo, no-op silencioso.
for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
    break;
  } catch {
    // siguiente candidato
  }
}

