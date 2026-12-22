import { describe, expect, it } from "vitest";
import { guessNature, natureOf } from "./ability-nature";

describe("guessNature", () => {
  it("lee pasiva y activa en el texto, con o sin acento ni mayúsculas", () => {
    expect(guessNature("Habilidad PASIVA: ve en la oscuridad")).toBe("passive");
    expect(guessNature("Activa. Golpe que aturde")).toBe("active");
    expect(guessNature("Cuesta 20 de maná")).toBe("active");
    expect(guessNature("Una vez por día")).toBe("active");
  });
  it("con costo o usos es activa; sin nada, sin decidir", () => {
    expect(guessNature("Golpe", { hasCost: true })).toBe("active");
    expect(guessNature("Golpe", { hasUses: true })).toBe("active");
    expect(guessNature("Golpe")).toBeNull();
  });
});

describe("natureOf", () => {
  it("lo guardado gana sobre lo deducido", () => {
    expect(natureOf({ nature: "passive", description: "Activa", costs: [] })).toBe("passive");
    expect(natureOf({ nature: null, description: "", costs: [{}] })).toBe("active");
  });
});
