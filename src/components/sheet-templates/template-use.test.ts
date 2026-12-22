import { describe, expect, test } from "vitest";
import type { SheetDefinition } from "@/lib/sheets/definition";
import { copyName, matchesName, templateChange, templateSize } from "./template-use";

const definition = {
  modules: [
    { key: "identidad", label: "Identidad", group: "hud", fields: [{}, {}] },
    { key: "stats", label: "Stats", group: "stats", enabled: false, fields: [{}] },
  ],
} as unknown as SheetDefinition;

describe("template-use", () => {
  test("el resumen cuenta solo los módulos activos", () => {
    expect(templateSize(definition)).toEqual({ modules: 1, fields: 2 });
  });

  test("busca sin tildes ni mayúsculas", () => {
    expect(matchesName("Invocación", " INVOCACION")).toBe(true);
    expect(matchesName("Invocación", "aliado")).toBe(false);
  });

  test("la copia toma el primer número libre y respeta el largo máximo", () => {
    expect(copyName("Aventurero", ["Aventurero"])).toBe("Aventurero (2)");
    expect(copyName("Aventurero (2)", ["Aventurero", "Aventurero (2)"])).toBe("Aventurero (3)");
    expect(copyName("a".repeat(120), [])).toHaveLength(120);
  });

  test("distingue lo que se aplica aparte de las listas en vivo", () => {
    const lists = { ...definition, itemOptions: { types: ["Arma"], rarities: [] } };
    expect(templateChange(definition, lists)).toEqual({ modules: false, lists: true });
    const modules = { ...definition, modules: definition.modules.slice(0, 1) };
    expect(templateChange(definition, modules)).toEqual({ modules: true, lists: false });
    expect(templateChange(definition, { ...definition })).toEqual({ modules: false, lists: false });
  });
});
