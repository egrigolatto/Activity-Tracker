import { cleanupE2eData, closeE2eDb, resetRateLimits } from "./db";

// Corre una vez antes de la suite: IP de tests limpia y sin restos de runs
// anteriores que hagan fallar el matcher de email único.
export default async function globalSetup(): Promise<void> {
  await cleanupE2eData();
  await resetRateLimits();
  await closeE2eDb();
}
