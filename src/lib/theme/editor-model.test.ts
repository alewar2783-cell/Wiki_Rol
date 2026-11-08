import { describe, expect, it, test } from "vitest";
import { FACTORY_THEME } from "./defaults";
import {
  applyPresetToTab,
  inheritFromBase,
  initialDraft,
  isDirty,
  rebaseOnWorld,
  setField,
} from "./editor-model";
import { presetToTheme, THEME_PRESETS } from "./presets";

const world = {
  ...FACTORY_THEME,
  colors: { ...FACTORY_THEME.colors, accent: "#c9a24a" },
};

describe("initialDraft", () => {
  it("el mundo parte de su tema y una campaña, del mundo con su diferencial encima", () => {
    expect(initialDraft(world, null)).toEqual(world);
    const campaign = initialDraft(world, { colors: { accent: "#b04a4a" } });
    expect(campaign.colors.accent).toBe("#b04a4a");
    expect(campaign.colors.text).toBe(world.colors.text);
  });
});

describe("setField e inheritFromBase", () => {
  it("cambia un campo sin tocar el original", () => {
    const next = setField(world, "colors", "text", "#ffffff");
    expect(next.colors.text).toBe("#ffffff");
    expect(world.colors.text).toBe(FACTORY_THEME.colors.text);
  });

  it("volver a heredar devuelve el valor del mundo", () => {
    const edited = setField(world, "shape", "radius", 3);
    expect(inheritFromBase(world, edited, "shape", "radius").shape.radius).toBe(world.shape.radius);
  });
});

describe("isDirty", () => {
  it("detecta un cambio de color y no un orden de claves distinto", () => {
    expect(isDirty(world, setField(world, "colors", "bg", "#000000"))).toBe(true);
    const reordered = {
      background: world.background,
      shape: world.shape,
      fonts: world.fonts,
      colors: world.colors,
    };
    expect(isDirty(world, reordered)).toBe(false);
  });
});

describe("applyPresetToTab", () => {
  it("reemplaza todo lo anterior y conserva la imagen de fondo de la pestaña", () => {
    const current = {
      ...world,
      background: { ...world.background, assetId: "e1d00000-0000-4000-8000-000000000f77" },
      colors: { ...world.colors, accent: "#123456" },
    };
    const preset = THEME_PRESETS.find((one) => one.id === "pixel");
    if (!preset) throw new Error("falta pixel");
    const next = applyPresetToTab(preset, current);
    expect(next.colors).toEqual(presetToTheme(preset).colors);
    expect(next.shape.radius).toBe(0);
    expect(next.background.assetId).toBe("e1d00000-0000-4000-8000-000000000f77");
    expect(next.background.fit).toBe(preset.theme.background.fit);
  });
});

describe("rebaseOnWorld", () => {
  const oldWorld = FACTORY_THEME;
  const newWorld = setField(oldWorld, "colors", "link", "#12ab34");

  test("una campaña que no tocó nada pasa a ser igual al mundo nuevo", () => {
    expect(rebaseOnWorld(oldWorld, newWorld, oldWorld)).toEqual(newWorld);
  });

  test("lo que la campaña cambió se conserva y lo demás sigue al mundo nuevo", () => {
    const campaign = setField(oldWorld, "colors", "accent", "#b04a4a");
    const rebased = rebaseOnWorld(oldWorld, newWorld, campaign);
    expect(rebased.colors.accent).toBe("#b04a4a");
    expect(rebased.colors.link).toBe("#12ab34");
  });

  test("si la campaña había cambiado lo mismo que cambió el mundo, queda lo suyo", () => {
    const campaign = setField(oldWorld, "colors", "link", "#ff0000");
    expect(rebaseOnWorld(oldWorld, newWorld, campaign).colors.link).toBe("#ff0000");
  });
});
