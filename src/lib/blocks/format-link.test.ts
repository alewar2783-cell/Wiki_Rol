import { describe, expect, it } from "vitest";
import { normalizeLinkHref } from "./format-link";

describe("normalizeLinkHref", () => {
  it("completa https cuando falta", () => {
    expect(normalizeLinkHref("ejemplo.com/ruta")).toBe("https://ejemplo.com/ruta");
  });
  it("respeta http y https", () => {
    expect(normalizeLinkHref("http://ejemplo.com/")).toBe("http://ejemplo.com/");
  });
  it("rechaza otros protocolos, espacios y texto suelto", () => {
    expect(normalizeLinkHref("javascript:alert(1)")).toBeNull();
    expect(normalizeLinkHref("ftp://x.com")).toBeNull();
    expect(normalizeLinkHref("hola mundo")).toBeNull();
    expect(normalizeLinkHref("palabra")).toBeNull();
    expect(normalizeLinkHref("  ")).toBeNull();
  });
});
