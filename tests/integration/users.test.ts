import { afterAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/db";
import { users } from "@/db/schema";

// Integración T2.1a: la tabla users y sus invariantes a nivel de BD.
// Todo corre dentro de una transacción que se revierte al final: no deja
// filas en la base compartida. Ver docs/development/testing-strategy.md.

const hasDb = Boolean(process.env.DATABASE_URL);

afterAll(async () => {
  if (hasDb) await closeDb();
});

class RollbackTest extends Error {}

describe.skipIf(!hasDb)("tabla users", () => {
  it("insert devuelve id, defaults de BD y password_hash null", async () => {
    const db = getDb();
    await expect(
      db
        .transaction(async (tx) => {
          const [u] = await tx
            .insert(users)
            .values({ email: `t21a-${Date.now()}@example.test` })
            .returning();
          expect(u.id).toBeTruthy();
          expect(u.sessionVersion).toBe(0); // D-22
          expect(u.passwordHash).toBeNull(); // cuenta Google pura (D-24)
          expect(u.createdAt).toBeInstanceOf(Date);
          throw new RollbackTest();
        })
        .catch((e: unknown) => {
          if (e instanceof RollbackTest) return "rolled-back";
          throw e;
        }),
    ).resolves.toBe("rolled-back");
  });

  it("rechaza emails duplicados por índice único", async () => {
    const db = getDb();
    const email = `dup-${Date.now()}@example.test`;
    // Drizzle envuelve el error de Postgres en `cause`; inspeccionamos la cadena.
    const messages = (e: unknown): string => {
      const parts: string[] = [];
      let cur: unknown = e;
      while (cur instanceof Error) {
        parts.push(cur.message);
        cur = cur.cause;
      }
      return parts.join(" | ");
    };
    let captured: string | null = null;
    await db
      .transaction(async (tx) => {
        await tx.insert(users).values({ email });
        await tx.insert(users).values({ email });
        throw new RollbackTest();
      })
      .catch((e: unknown) => {
        if (e instanceof RollbackTest) {
          throw new Error("el duplicado NO fue rechazado por la BD");
        }
        captured = messages(e);
      });
    expect(captured).toMatch(/duplicate key|violates unique constraint/i);
  });
});
