import { describe, expect, it } from "vitest";
import { FACTORY_THEME } from "./defaults";
import { diffAgainst, fieldIsInherited, inheritField, mergeTheme } from "./merge";

const world = {
  ...FACTORY_THEME,
  colors: { ...FACTORY_THEME.colors, accent: "#c9a24a", text: "#f0f0f0" },
};

describe("mergeTheme", () => {
  it("una campaña con solo el acento deja el resto del mundo", () => {
    const merged = mergeTheme(world, { colors: { accent: "#b04a4a" } });
    expect(merged.colors.accent).toBe("#b04a4a");
    expect(merged.colors.text).toBe("#f0f0f0");
    expect(merged.fonts).toEqual(world.fonts);
  });

  it("si el mundo cambia después otro color, la campaña lo hereda", () => {
    const diff = { colors: { accent: "#b04a4a" } };
    const later = { ...world, colors: { ...world.colors, text: "#ffffff" } };
    expect(mergeTheme(later, diff).colors.text).toBe("#ffffff");
    expect(mergeTheme(later, diff).colors.accent).toBe("#b04a4a");
  });

  it("sin diferencial devuelve el mismo tema", () => {
    expect(mergeTheme(world, {})).toEqual(world);
  });
});

describe("diffAgainst", () => {
  it("guarda solo lo distinto, y mezclar de vuelta da el tema editado", () => {
    const edited = {
      ...world,
      colors: { ...world.colors, accent: "#112233" },
      shape: { ...world.shape, radius: 2 },
    };
    const diff = diffAgainst(world, edited);
    expect(diff).toEqual({ colors: { accent: "#112233" }, shape: { radius: 2 } });
    expect(mergeTheme(world, diff)).toEqual(edited);
  });

  it("de dos temas iguales sale vacío", () => {
    expect(diffAgainst(world, world)).toEqual({});
  });
});

describe("herencia por campo", () => {
  const diff = { colors: { accent: "#b04a4a" } };

  it("dice qué está heredado", () => {
    expect(fieldIsInherited(diff, "colors", "accent")).toBe(false);
    expect(fieldIsInherited(diff, "colors", "text")).toBe(true);
    expect(fieldIsInherited(diff, "shape", "radius")).toBe(true);
  });

  it("volver a heredar quita la clave y el grupo vacío", () => {
    expect(inheritField(diff, "colors", "accent")).toEqual({});
    expect(inheritField({ colors: { accent: "#1", text: "#2" } }, "colors", "accent")).toEqual({
      colors: { text: "#2" },
    });
  });
});
