import { describe, expect, it } from "vitest";
import { FACTORY_THEME } from "./defaults";
import { COLOR_KEYS, parseTheme, parseThemeDiff } from "./schema";

describe("parseTheme", () => {
  it("acepta el tema de fábrica", () => {
    expect(parseTheme(FACTORY_THEME)).toEqual(FACTORY_THEME);
  });

  it("tiene 14 colores", () => {
    expect(COLOR_KEYS).toHaveLength(14);
  });

  it("rechaza un color de tres dígitos", () => {
    const bad = { ...FACTORY_THEME, colors: { ...FACTORY_THEME.colors, bg: "#123" } };
    expect(parseTheme(bad)).toBeNull();
  });

  it("rechaza un radio fuera de rango, una fuente fuera de la lista y claves de más", () => {
    expect(
      parseTheme({ ...FACTORY_THEME, shape: { ...FACTORY_THEME.shape, radius: 99 } }),
    ).toBeNull();
    expect(
      parseTheme({ ...FACTORY_THEME, fonts: { ...FACTORY_THEME.fonts, body: "comic-sans" } }),
    ).toBeNull();
    expect(parseTheme({ ...FACTORY_THEME, extra: 1 })).toBeNull();
  });

  it("rechaza un fondo que no es un uuid", () => {
    const bad = { ...FACTORY_THEME, background: { ...FACTORY_THEME.background, assetId: "x" } };
    expect(parseTheme(bad)).toBeNull();
  });
});

describe("parseThemeDiff", () => {
  it("conserva lo válido y descarta lo inválido", () => {
    const diff = parseThemeDiff({
      colors: { accent: "#aa0000", bg: "no-es-color", desconocido: "#ffffff" },
      shape: { radius: 3, shadow: "xl" },
      fonts: { body: "lora", display: "x;}" },
      basura: true,
    });
    expect(diff).toEqual({
      colors: { accent: "#aa0000" },
      shape: { radius: 3 },
      fonts: { body: "lora" },
    });
  });

  it("de algo que no es un objeto devuelve un diferencial vacío", () => {
    expect(parseThemeDiff(null)).toEqual({});
    expect(parseThemeDiff("x")).toEqual({});
  });
});
