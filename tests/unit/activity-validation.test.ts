import { describe, expect, it } from "vitest";
import {
  allowedTransitions,
  createActivitySchema,
  isValidStatusTransition,
  updateActivitySchema,
} from "@/lib/validations/activity";

describe("tabla de transiciones de estado (domain-model, RN-14)", () => {
  it("permitidas", () => {
    expect(isValidStatusTransition("active", "paused")).toBe(true);
    expect(isValidStatusTransition("paused", "active")).toBe(true);
    expect(isValidStatusTransition("active", "completed")).toBe(true);
    expect(isValidStatusTransition("completed", "active")).toBe(true); // reactivación
    expect(isValidStatusTransition("archived", "active")).toBe(true); // única salida del archivado
    expect(isValidStatusTransition("paused", "archived")).toBe(true);
    expect(isValidStatusTransition("completed", "archived")).toBe(true);
  });

  it("rechazadas: auto-transición y saltos que saltan estados", () => {
    expect(isValidStatusTransition("active", "active")).toBe(false);
    expect(isValidStatusTransition("archived", "paused")).toBe(false);
    expect(isValidStatusTransition("archived", "completed")).toBe(false);
    expect(isValidStatusTransition("paused", "completed")).toBe(false); // pasa por active
  });

  it("allowedTransitions coincide con la tabla", () => {
    expect(allowedTransitions("archived")).toEqual(["active"]);
    expect(allowedTransitions("active")).toContain("paused");
  });
});

describe("createActivitySchema (RF-07)", () => {
  const valid = { name: "DocuMind", categorySlug: "proyecto" as const };

  it("acepta lo mínimo y normaliza", () => {
    const parsed = createActivitySchema.parse({
      ...valid,
      name: "  DocuMind ",
      description: "   ",
    });
    expect(parsed.name).toBe("DocuMind");
    expect(parsed.description).toBeUndefined();
  });

  it("rechaza nombre vacío, exceso de longitud y slug inexistente", () => {
    expect(
      createActivitySchema.safeParse({ ...valid, name: " " }).success,
    ).toBe(false);
    expect(
      createActivitySchema.safeParse({ ...valid, name: "x".repeat(121) })
        .success,
    ).toBe(false);
    expect(
      createActivitySchema.safeParse({ ...valid, categorySlug: "trading" })
        .success,
    ).toBe(false);
  });
});

describe("updateActivitySchema (RF-09, patch)", () => {
  it("todo opcional: patch vacío válido", () => {
    expect(updateActivitySchema.safeParse({}).success).toBe(true);
  });
  it("valida solo lo presente", () => {
    expect(updateActivitySchema.safeParse({ name: "" }).success).toBe(false);
    expect(
      updateActivitySchema.safeParse({ categorySlug: "curso" }).success,
    ).toBe(true);
  });
});
