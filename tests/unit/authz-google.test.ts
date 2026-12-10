import { describe, expect, it } from "vitest";
import { isGoogleEmailVerified } from "@/lib/authz-google";

describe("isGoogleEmailVerified (guard D-24)", () => {
  it("solo true cuando Google afirma email_verified", () => {
    expect(isGoogleEmailVerified({ email_verified: true })).toBe(true);
  });

  it("rechaza perfil sin verificación, ausente o malformado", () => {
    expect(isGoogleEmailVerified({ email_verified: false })).toBe(false);
    expect(isGoogleEmailVerified({})).toBe(false);
    expect(isGoogleEmailVerified(null)).toBe(false);
    expect(isGoogleEmailVerified(undefined)).toBe(false);
    expect(isGoogleEmailVerified({ email_verified: "true" })).toBe(false); // no truthy laxo
  });
});
