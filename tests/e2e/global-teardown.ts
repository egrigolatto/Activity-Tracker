import { cleanupE2eData, closeE2eDb } from "./db";

// Barrido final: no deja datos de prueba en la BD compartida.
export default async function globalTeardown(): Promise<void> {
  await cleanupE2eData();
  await closeE2eDb();
}
