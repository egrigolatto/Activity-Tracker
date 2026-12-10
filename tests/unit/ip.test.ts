import { describe, expect, it } from "vitest";
import { clientIpFromForwardedFor } from "@/lib/ip";

describe("clientIpFromForwardedFor (D-29)", () => {
  it("toma el primer hop (cliente real) y lo trimea", () => {
    expect(
      clientIpFromForwardedFor("203.0.113.7, 70.41.3.18, 150.172.238.14"),
    ).toBe("203.0.113.7");
  });

  it("valor único sin comas", () => {
    expect(clientIpFromForwardedFor("  2001:db8::42  ")).toBe("2001:db8::42");
  });

  it("header ausente o vacío → unknown (no revienta)", () => {
    expect(clientIpFromForwardedFor(null)).toBe("unknown");
    expect(clientIpFromForwardedFor("")).toBe("unknown");
    expect(clientIpFromForwardedFor("  ")).toBe("unknown");
  });
});
