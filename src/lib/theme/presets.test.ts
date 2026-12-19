import { describe, expect, it } from "vitest";
import { checkContrast, contrastRatio } from "./contrast";
import { colorSchemeOf, VISIBILITY_COLORS } from "./css";
import { FACTORY_THEME, LEGACY_FACTORY_THEME } from "./defaults";
import { isFontId } from "./fonts";
import { presetToTheme, THEME_PRESETS } from "./presets";
import { themeSchema } from "./schema";

const byId = (id: string) => {
  const preset = THEME_PRESETS.find((one) => one.id === id);
  if (!preset) throw new Error(`falta el estilo ${id}`);
  return preset;
};

describe("THEME_PRESETS", () => {
  it("son diez, con ids únicos y en el orden de la spec", () => {
    expect(THEME_PRESETS.map((preset) => preset.id)).toEqual([
      "noche-azul",
      "fantasia-oscura",
      "pergamino",
      "sci-fi",
      "terror",
      "pixel",
      "steampunk",
      "bosque",
      "maritimo",
      "cyberpunk",
    ]);
  });

  it("Noche azul es el tema de fábrica y Fantasía oscura, el de antes del rediseño", () => {
    expect(presetToTheme(byId("noche-azul"))).toEqual(FACTORY_THEME);
    expect(presetToTheme(byId("fantasia-oscura"))).toEqual(LEGACY_FACTORY_THEME);
  });

  it.each(THEME_PRESETS.map((preset) => [preset.id, preset] as const))(
    "%s valida con el esquema, cumple AA y usa fuentes de la lista",
    (_id, preset) => {
      const theme = presetToTheme(preset);
      expect(themeSchema.safeParse(theme).success).toBe(true);
      expect(checkContrast(theme.colors)).toEqual([]);
      expect(isFontId(theme.fonts.display)).toBe(true);
      expect(isFontId(theme.fonts.body)).toBe(true);
      expect(theme.background.assetId).toBeNull();
    },
  );

  it.each(THEME_PRESETS.map((preset) => [preset.id, preset] as const))(
    "%s: los avisos de visibilidad («Secreta», «Privada»…) se leen con AA",
    (_id, preset) => {
      const { colors } = presetToTheme(preset);
      for (const color of Object.values(VISIBILITY_COLORS[colorSchemeOf(colors)])) {
        for (const back of [colors.canvas, colors.panel_bg]) {
          expect(contrastRatio(color, back), `${color} sobre ${back}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    },
  );

  it("Pixel usa una fuente de píxeles y esquinas sin redondear", () => {
    const theme = presetToTheme(byId("pixel"));
    expect(["press-start-2p", "vt323"]).toContain(theme.fonts.display);
    expect(theme.shape.radius).toBe(0);
  });

  it("Pergamino es claro y los demás, oscuros", () => {
    for (const preset of THEME_PRESETS) {
      const expected = preset.id === "pergamino" ? "light" : "dark";
      expect(colorSchemeOf(presetToTheme(preset).colors), preset.id).toBe(expected);
    }
  });
});
