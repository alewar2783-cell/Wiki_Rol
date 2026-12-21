import { describe, expect, it } from "vitest";
import { barCatalogFrom, cleanBarList, missingBars } from "./bar-catalog";

describe("barras del mundo", () => {
  it("sin lista guardada queda solo Vida", () => {
    expect(barCatalogFrom({})).toEqual(["Vida"]);
    expect(barCatalogFrom(null)).toEqual(["Vida"]);
  });

  it("limpia repetidos sin importar mayúsculas ni tildes, y Vida va primero", () => {
    expect(cleanBarList(["Mana", "maná", " Poder demoníaco ", "", "vida", 3])).toEqual([
      "Vida",
      "Mana",
      "Poder demoníaco",
    ]);
  });

  it("ofrece solo las que el módulo todavía no tiene", () => {
    expect(missingBars(["Vida", "Maná", "Poder divino"], ["vida", "MANA"])).toEqual([
      "Poder divino",
    ]);
  });
});
