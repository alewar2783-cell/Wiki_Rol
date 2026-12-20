import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast";
import { effectiveVeil, GLASS, glassOver, mixHex } from "./glass";
import { presetToTheme, THEME_PRESETS } from "./presets";

describe("mixHex", () => {
  it("mezcla como color-mix en srgb", () => {
    expect(mixHex("#ffffff", "#000000", 100)).toBe("#ffffff");
    expect(mixHex("#ffffff", "#000000", 0)).toBe("#000000");
    expect(mixHex("#ffffff", "#000000", 50)).toBe("#808080");
  });
});

describe("effectiveVeil", () => {
  it("el velo nunca baja del mínimo fijo, pero el GM lo puede subir", () => {
    expect(effectiveVeil(0)).toBe(GLASS.minVeil);
    expect(effectiveVeil(90)).toBe(90);
  });
});

// La peor imagen posible para cada tema: blanca detrás de uno oscuro, negra detrás de uno claro. Con el velo mínimo,
// el texto (también el secundario) sobre un panel de vidrio tiene que seguir llegando a AA.
describe.each(THEME_PRESETS.map((preset) => [preset.id, presetToTheme(preset).colors] as const))(
  "%s sobre vidrio",
  (_id, colors) => {
    it.each(["#ffffff", "#000000"])("con una imagen %s el texto llega a AA", (image) => {
      const back = glassOver(colors.canvas, colors.bg, image, 0);
      for (const text of [colors.text, colors.text_muted, colors.link]) {
        expect(contrastRatio(text, back), `${text} sobre ${back}`).toBeGreaterThanOrEqual(4.5);
      }
    });
  },
);
