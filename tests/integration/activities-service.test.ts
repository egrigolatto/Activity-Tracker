import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inArray } from "drizzle-orm";
import { closeDb, getDb } from "@/db";
import { users } from "@/db/schema";
import {
  changeActivityStatus,
  createActivity,
  deleteActivity,
  getActivity,
  getActivityDeletionInfo,
  listActivities,
  updateActivity,
} from "@/server/activity-service";

// Integración T3.2: aislamiento de dueño y ciclo de vida (RN-01/05/11/14/15).

const hasDb = Boolean(process.env.DATABASE_URL);
const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
let u1 = "";
let u2 = "";

beforeAll(async () => {
  if (!hasDb) return;
  const rows = await getDb()
    .insert(users)
    .values([
      { email: `e2e-a-u1-${stamp}@example.test` },
      { email: `e2e-a-u2-${stamp}@example.test` },
    ])
    .returning({ id: users.id });
  u1 = rows[0].id;
  u2 = rows[1].id;
});

afterAll(async () => {
  if (!hasDb) return;
  await getDb()
    .delete(users)
    .where(inArray(users.id, [u1, u2])); // cascade limpia activities
  await closeDb();
});

describe.skipIf(!hasDb)("activity-service", () => {
  it("crea y lista solo las del dueño; ajenas invisibles", async () => {
    const made = await createActivity(u1, {
      name: "DocuMind",
      description: "pgvector",
      categorySlug: "proyecto",
    });
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(made.data.categorySlug).toBe("proyecto");
    expect(made.data.status).toBe("active");

    await createActivity(u2, { name: "Secreto U2", categorySlug: "curso" });

    const list1 = await listActivities(u1);
    expect(list1.map((a) => a.name)).toContain("DocuMind");
    expect(list1.some((a) => a.name === "Secreto U2")).toBe(false);

    // U1 accediendo por id al recurso de U2 → null (404 semántico, RF-05)
    const foreign = await getActivity(u1, list1[0].id); // el propio, OK
    expect(foreign).not.toBeNull();
    const u2s = await listActivities(u2);
    expect(await getActivity(u1, u2s[0].id)).toBeNull();
  });

  it("update: dueño puede editar; no dueño no toca nada", async () => {
    const made = await createActivity(u1, {
      name: "Editame",
      categorySlug: "otro",
    });
    if (!made.ok) throw new Error("setup");
    const updated = await updateActivity(u1, made.data.id, {
      name: "Editado",
      description: "nota",
    });
    expect(
      updated.ok && (updated as { data: { name: string } }).data.name,
    ).toBe("Editado");
    const hijack = await updateActivity(u2, made.data.id, { name: "robado" });
    expect(hijack.ok).toBe(false);
    if (!hijack.ok) expect(hijack.error).toBe("not_found");
    expect((await getActivity(u1, made.data.id))?.name).toBe("Editado");
  });

  it("changeStatus: ciclo válido y transiciones prohibidas (RN-14)", async () => {
    const made = await createActivity(u1, {
      name: "Estados",
      categorySlug: "personal",
    });
    if (!made.ok) throw new Error("setup");
    const id = made.data.id;

    expect((await changeActivityStatus(u1, id, "paused")).ok).toBe(true);
    expect((await changeActivityStatus(u1, id, "completed")).ok).toBe(false); // paused→completed no
    expect((await changeActivityStatus(u1, id, "active")).ok).toBe(true);
    expect((await changeActivityStatus(u1, id, "completed")).ok).toBe(true);
    expect((await changeActivityStatus(u1, id, "active")).ok).toBe(true); // reactivación
    expect((await changeActivityStatus(u1, id, "archived")).ok).toBe(true);
    expect((await changeActivityStatus(u1, id, "paused")).ok).toBe(false); // archivada no va a paused

    // ajenos: ni ver el estado
    expect((await changeActivityStatus(u2, id, "active")).ok).toBe(false);
  });

  it("deletion info y borrado definitivo en cascada por dueño", async () => {
    const made = await createActivity(u1, {
      name: "Borrar",
      categorySlug: "lectura",
    });
    if (!made.ok) throw new Error("setup");
    const info = await getActivityDeletionInfo(u1, made.data.id);
    expect(info?.name).toBe("Borrar");
    expect(info?.sessionCount).toBe(0); // F5 traerá el conteo real

    expect(await getActivityDeletionInfo(u2, made.data.id)).toBeNull();
    const removed = await deleteActivity(u1, made.data.id);
    expect(removed.ok).toBe(true);
    expect(await getActivity(u1, made.data.id)).toBeNull();
    expect((await deleteActivity(u1, made.data.id)).ok).toBe(false); // idem delete → not_found
  });
});
