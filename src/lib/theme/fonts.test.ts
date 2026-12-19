import { describe, expect, it } from "vitest";
import { fontVar, isFontId, THEME_FONTS } from "./fonts";

describe("THEME_FONTS", () => {
  it("no repite ids y todos son minúsculas con guiones", () => {
    const ids = THEME_FONTS.map((font) => font.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("incluye las dos de fábrica", () => {
    expect(isFontId("alegreya")).toBe(true);
    expect(isFontId("source-sans-3")).toBe(true);
  });

  it("solo acepta ids de la lista", () => {
    expect(isFontId("comic-sans")).toBe(false);
    expect(isFontId("x;}")).toBe(false);
    expect(isFontId(3)).toBe(false);
  });

  it("arma la variable CSS", () => {
    expect(fontVar("eb-garamond")).toBe("var(--font-eb-garamond)");
  });

  it("los números van en Source Sans 3 aunque la letra sea Alegreya", () => {
    expect(fontVar("alegreya")).toBe("var(--font-wiki-numeros), var(--font-alegreya)");
  });
});
