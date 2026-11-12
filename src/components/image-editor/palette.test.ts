import { describe, expect, it } from "vitest";
import { FIXED_PALETTE, THEME_COLOR_TOKENS, buildPalette, parseCssColor } from "./palette";

describe("parseCssColor", () => {
  it("acepta #rrggbb y #rgb y devuelve #rrggbb en minúsculas", () => {
    expect(parseCssColor("#D4A24C")).toBe("#d4a24c");
    expect(parseCssColor(" #fa0 ")).toBe("#ffaa00");
  });

  it("convierte rgb() con comas o con espacios", () => {
    expect(parseCssColor("rgb(212, 162, 76)")).toBe("#d4a24c");
    expect(parseCssColor("rgb(212 162 76)")).toBe("#d4a24c");
    expect(parseCssColor("rgba(0, 0, 255, 0.5)")).toBe("#0000ff");
  });

  it("rechaza lo que no sabe leer (nombres, vacío, fuera de rango)", () => {
    expect(parseCssColor("")).toBeNull();
    expect(parseCssColor("red")).toBeNull();
    expect(parseCssColor("var(--wiki-accent)")).toBeNull();
    expect(parseCssColor("rgb(300, 0, 0)")).toBeNull();
    expect(parseCssColor("#12345")).toBeNull();
  });
});

describe("buildPalette", () => {
  it("empieza por los 8 colores fijos, todos #rrggbb en minúsculas y distintos", () => {
    expect(FIXED_PALETTE).toHaveLength(8);
    for (const c of FIXED_PALETTE) expect(c.value).toMatch(/^#[0-9a-f]{6}$/);
    expect(new Set(FIXED_PALETTE.map((c) => c.value)).size).toBe(8);
    expect(buildPalette(() => "").slice(0, 8)).toEqual(FIXED_PALETTE);
  });

  it("suma los tokens del tema que se pueden leer, tal como los da getComputedStyle", () => {
    const values: Record<string, string> = {
      "--wiki-accent": "rgb(212, 162, 76)",
      "--wiki-text": "#e6e6eb",
    };
    const palette = buildPalette((cssVar) => values[cssVar] ?? "");
    const extra = palette.slice(8);
    expect(extra.map((c) => c.value)).toEqual(["#d4a24c", "#e6e6eb"]);
    expect(THEME_COLOR_TOKENS.map((t) => t.cssVar)).toContain("--wiki-accent");
  });

  it("no repite un color que ya está (ni fijo ni de otro token)", () => {
    const palette = buildPalette(() => "#ef4444");
    const values = palette.map((c) => c.value);
    expect(new Set(values).size).toBe(values.length);
    expect(values).toHaveLength(8);
  });
});
