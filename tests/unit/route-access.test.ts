import { describe, expect, it } from "vitest";
import {
  pickSessionCookieName,
  proxyRedirect,
  routeKind,
} from "@/lib/route-access";

describe("routeKind (RF-06)", () => {
  it("clasifica auth, protegidas y públicas", () => {
    expect(routeKind("/login")).toBe("auth");
    expect(routeKind("/register")).toBe("auth");
    expect(routeKind("/account")).toBe("protected");
    expect(routeKind("/activities/123")).toBe("protected");
    expect(routeKind("/timer/some-uuid")).toBe("protected");
    expect(routeKind("/dashboard")).toBe("protected");
    expect(routeKind("/")).toBe("public");
    expect(routeKind("/api/auth/session")).toBe("public");
  });

  it("prefijos parciales no confunden (/accounting ≠ /account)", () => {
    expect(routeKind("/accounting")).toBe("public");
  });
});

describe("proxyRedirect", () => {
  it("sin sesión en ruta protegida → /login", () => {
    expect(proxyRedirect("protected", false)).toBe("/login");
  });
  it("con sesión en página de auth → /account", () => {
    expect(proxyRedirect("auth", true)).toBe("/account");
  });

  it("elige la cookie de sesión según esquema (D-30)", () => {
    expect(
      pickSessionCookieName({ "__Secure-authjs.session-token": "jwe" }),
    ).toBe("__Secure-authjs.session-token");
    expect(pickSessionCookieName({ "authjs.session-token": "jwe" })).toBe(
      "authjs.session-token",
    );
    expect(pickSessionCookieName({ otra: "x" })).toBeUndefined();
    expect(pickSessionCookieName({})).toBeUndefined();
  });
  it("casos que dejan pasar", () => {
    expect(proxyRedirect("protected", true)).toBeNull();
    expect(proxyRedirect("auth", false)).toBeNull();
    expect(proxyRedirect("public", false)).toBeNull();
  });
});
