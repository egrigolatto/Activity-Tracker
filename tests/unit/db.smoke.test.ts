import { afterAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { closeDb, getDb } from "@/db";

// Smoke de capa de datos (T1.3). Con DATABASE_URL (dev + CI con servicio)
// verifica conexión real; sin ella, verifica el fallo temprano documentado.
// Ver docs/development/testing-strategy.md.

const hasDb = Boolean(process.env.DATABASE_URL);

afterAll(async () => {
  if (hasDb) await closeDb();
});

describe.skipIf(!hasDb)("conexión a Neon", () => {
  it("resuelve `select 1` a través de Drizzle", async () => {
    const db = getDb();
    const { rows } = await db.execute<{ ok: number }>(sql`select 1 as ok`);
    expect(rows[0]?.ok).toBe(1);
  });
});

describe.skipIf(hasDb)("configuración ausente", () => {
  it("getDb() falla temprano con mensaje claro", () => {
    expect(() => getDb()).toThrow(/DATABASE_URL/);
  });
});
