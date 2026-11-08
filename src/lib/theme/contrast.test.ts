import { describe, expect, it } from "vitest";
import { checkContrast, contrastRatio } from "./contrast";
import { FACTORY_THEME } from "./defaults";

describe("contrastRatio", () => {
  it("negro sobre blanco es 21", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
  });

  it("no depende del orden", () => {
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(contrastRatio("#ffffff", "#777777"), 5);
  });

  it("un gris medio sobre blanco queda justo bajo 4,5", () => {
    const ratio = contrastRatio("#777777", "#ffffff");
    expect(ratio).toBeGreaterThan(4.4);
    expect(ratio).toBeLessThan(4.5);
  });
});

describe("checkContrast", () => {
  it("el tema de fábrica no tiene avisos", () => {
    expect(checkContrast(FACTORY_THEME.colors)).toEqual([]);
  });

  it("avisa de un texto casi igual al lienzo, con la proporción y los dos colores", () => {
    const issues = checkContrast({ ...FACTORY_THEME.colors, text: "#1c1f27" });
    const issue = issues.find((one) => one.foreground === "text" && one.background === "canvas");
    expect(issue).toBeDefined();
    expect(issue?.required).toBe(4.5);
    expect(issue?.ratio).toBeLessThan(4.5);
  });

  it("exige solo 3:1 al acento sobre el lienzo", () => {
    const issues = checkContrast({ ...FACTORY_THEME.colors, accent: "#1c1f27" });
    expect(issues.find((one) => one.foreground === "accent")?.required).toBe(3);
  });
});
