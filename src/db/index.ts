import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

// Driver serverless de Neon vía WebSockets: soporta transacciones
// (RNF-05) y funciona en el runtime Node de Vercel.
// El Pool se cachea en globalThis para sobrevivir al HMR de `next dev`
// y no agotar conexiones en desarrollo.
const globalForDb = globalThis as {
  __activityTrackerPool?: Pool;
};

function getPool(connectionString: string): Pool {
  if (!globalForDb.__activityTrackerPool) {
    globalForDb.__activityTrackerPool = new Pool({ connectionString });
  }
  return globalForDb.__activityTrackerPool;
}

export function createDb(connectionString: string) {
  return drizzle({ client: getPool(connectionString), schema });
}

export type Db = ReturnType<typeof createDb>;

let db: Db | undefined;

/** Acceso perezoso: falla temprano y con mensaje claro si falta config. */
export function getDb(): Db {
  if (!db) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error(
        "DATABASE_URL no está configurada. Copia .env.example a .env.local (ver README).",
      );
    }
    db = createDb(url);
  }
  return db;
}

/** Cierra el pool (tests y shutdown). */
export async function closeDb(): Promise<void> {
  await globalForDb.__activityTrackerPool?.end();
  globalForDb.__activityTrackerPool = undefined;
  db = undefined;
}
