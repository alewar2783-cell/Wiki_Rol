import { describe, expect, it } from "vitest";
import { DEFAULT_FILTERS, type Filters } from "./schema";
import { filterPlan, isIdentity, posterizeLevels, tintPixels } from "./filters";

const names = (f: Filters) => filterPlan(f).map((s) => s.name);

describe("filterPlan", () => {
  it("sin filtros no hay pasos y es identidad", () => {
    expect(filterPlan(DEFAULT_FILTERS)).toEqual([]);
    expect(isIdentity(DEFAULT_FILTERS)).toBe(true);
  });

  it("brillo y sepia salen en ese orden", () => {
    const f = { ...DEFAULT_FILTERS, sepia: true, brightness: 0.3 };
    expect(names(f)).toEqual(["brighten", "sepia"]);
    expect(isIdentity(f)).toBe(false);
  });

  it("saturación y tono juntos dan un único paso hsl", () => {
    const f = { ...DEFAULT_FILTERS, saturation: 0.5, hue: 40 };
    const plan = filterPlan(f);
    expect(plan).toHaveLength(1);
    expect(plan[0]).toEqual({ name: "hsl", params: { saturation: 0.5, hue: 40 } });
  });

  it("solo el tono también activa hsl", () => {
    expect(names({ ...DEFAULT_FILTERS, hue: -90 })).toEqual(["hsl"]);
  });

  it("pixelate 0 y posterize 0 no generan paso", () => {
    expect(names({ ...DEFAULT_FILTERS, pixelate: 0, posterize: 0 })).toEqual([]);
  });

  it("un tinte con cantidad 0 no genera paso", () => {
    expect(names({ ...DEFAULT_FILTERS, tint: { color: "#ff0000", amount: 0 } })).toEqual([]);
  });

  it("con todo activo respeta el orden fijo", () => {
    const f: Filters = {
      brightness: 0.1,
      contrast: 20,
      saturation: 0.2,
      hue: 10,
      sepia: true,
      grayscale: true,
      pixelate: 8,
      posterize: 6,
      tint: { color: "#336699", amount: 0.4 },
    };
    expect(names(f)).toEqual([
      "brighten",
      "contrast",
      "hsl",
      "sepia",
      "grayscale",
      "pixelate",
      "posterize",
      "tint",
    ]);
  });

  it("los parámetros llevan los valores del filtro", () => {
    const f: Filters = {
      ...DEFAULT_FILTERS,
      pixelate: 12,
      tint: { color: "#336699", amount: 0.4 },
    };
    const plan = filterPlan(f);
    expect(plan.find((s) => s.name === "pixelate")?.params).toEqual({ pixelSize: 12 });
    expect(plan.find((s) => s.name === "tint")?.params).toEqual({ color: "#336699", amount: 0.4 });
  });
});

describe("tintPixels", () => {
  it("amount 1 lleva el píxel al color y conserva el alfa", () => {
    const px = new Uint8ClampedArray([255, 0, 0, 200]);
    tintPixels(px, "#0000ff", 1);
    expect(Array.from(px)).toEqual([0, 0, 255, 200]);
  });

  it("amount 0 no cambia nada", () => {
    const px = new Uint8ClampedArray([255, 0, 0, 200]);
    tintPixels(px, "#0000ff", 0);
    expect(Array.from(px)).toEqual([255, 0, 0, 200]);
  });

  it("amount 0,5 mezcla a medias", () => {
    const px = new Uint8ClampedArray([255, 0, 0, 200]);
    tintPixels(px, "#0000ff", 0.5);
    expect(Array.from(px)).toEqual([128, 0, 128, 200]);
  });

  it("recorre todos los píxeles", () => {
    const px = new Uint8ClampedArray([255, 0, 0, 10, 0, 255, 0, 20]);
    tintPixels(px, "#000000", 1);
    expect(Array.from(px)).toEqual([0, 0, 0, 10, 0, 0, 0, 20]);
  });
});

describe("posterizeLevels", () => {
  it("es monótono creciente y queda en 0…1", () => {
    let prev = -Infinity;
    for (let steps = 2; steps <= 32; steps++) {
      const v = posterizeLevels(steps);
      expect(v).toBeGreaterThan(prev);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      prev = v;
    }
  });

  it("2 pasos es menos que 32 pasos", () => {
    expect(posterizeLevels(2)).toBeLessThan(posterizeLevels(32));
  });
});
