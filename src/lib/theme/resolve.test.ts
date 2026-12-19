import { describe, expect, it } from "vitest";
import { FACTORY_THEME, LEGACY_FACTORY_THEME } from "./defaults";
import { markPreset, PRESET_MAX, resolveTheme, storableFonts, type ThemeRow } from "./resolve";

const row = (preset: string | null, accent?: string): ThemeRow => ({
  colors: accent ? { accent } : {},
  fonts: {},
  shape: {},
  background: {},
  preset,
});

describe("resolveTheme", () => {
  it("sin filas, la fábrica de hoy", () => {
    expect(resolveTheme(null, null)).toEqual(FACTORY_THEME);
  });

  it("una fila sin marca es de antes del rediseño; con marca, de ahora", () => {
    expect(resolveTheme(row(null), null)).toEqual(LEGACY_FACTORY_THEME);
    expect(resolveTheme(row("pixel"), null)).toEqual(LEGACY_FACTORY_THEME);
    expect(resolveTheme(row(markPreset(null)), null)).toEqual(FACTORY_THEME);
  });

  it("una campaña vieja en un mundo sin tema conserva la fábrica vieja; con tema de mundo, hereda de él", () => {
    expect(resolveTheme(null, row(null, "#112233")).colors).toEqual({
      ...LEGACY_FACTORY_THEME.colors,
      accent: "#112233",
    });
    const theme = resolveTheme(row("noche-azul@2"), row(null, "#112233"));
    expect(theme.colors).toEqual({ ...FACTORY_THEME.colors, accent: "#112233" });
  });
});

describe("markPreset", () => {
  it("la marca entra en las 40 letras de la columna", () => {
    expect(markPreset("x".repeat(PRESET_MAX))).toHaveLength(40);
  });
});

describe("storableFonts", () => {
  it("omite las letras de la app cuando ya se heredan y deja las demás", () => {
    expect(storableFonts({ display: "alegreya", body: "lora" }, FACTORY_THEME.fonts)).toEqual({
      body: "lora",
    });
  });

  it("no inventa: si habría que escribirlas, avisa", () => {
    expect(storableFonts({ display: "alegreya" }, LEGACY_FACTORY_THEME.fonts)).toBeNull();
  });
});
