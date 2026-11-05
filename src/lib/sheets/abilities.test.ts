import { describe, expect, test } from "vitest";
import {
  abilityCategories,
  type AbilitySummary,
  costSummary,
  costText,
  groupAbilities,
  resourceFieldsFromTargets,
} from "./abilities";
import type { SheetField } from "./variables";

const field = (key: string, label: string): SheetField => ({
  id: `f-${key}`,
  moduleId: "m",
  key,
  label,
  kind: "resource",
  config: {},
  value: {},
  formula: null,
  origin: "template",
  isHidden: false,
  position: "a",
});
const ctx = {
  fields: [field("mana", "Maná")],
  items: [{ id: "i1", name: "Poción" }],
};
const ability = (name: string, category: string | null): AbilitySummary => ({
  id: name,
  name,
  category,
  level: null,
  rangeText: null,
  description: "",
});

describe("costText", () => {
  test("un recurso y un objeto se escriben con su nombre", () => {
    expect(costText({ kind: "resource", key: "mana", amount: 2 }, ctx)).toEqual({
      text: "2 Maná",
      broken: false,
    });
    expect(costText({ kind: "item", itemId: "i1", amount: 1 }, ctx)).toEqual({
      text: "1 Poción",
      broken: false,
    });
  });

  test("un recurso o un objeto que ya no existe se marca roto", () => {
    expect(costText({ kind: "resource", key: "ki", amount: 3 }, ctx).broken).toBe(true);
    expect(costText({ kind: "item", itemId: "nada", amount: 1 }, ctx).broken).toBe(true);
  });
});

describe("costSummary", () => {
  test("une varios costos con coma", () => {
    expect(
      costSummary(
        [
          { kind: "resource", key: "mana", amount: 2 },
          { kind: "item", itemId: "i1", amount: 1 },
        ],
        ctx,
      ),
    ).toBe("2 Maná, 1 Poción");
    expect(costSummary([], ctx)).toBe("");
  });
});

describe("groupAbilities", () => {
  const list = [
    ability("Bóla de fuego", "Hechizos"),
    ability("Golpe", "Técnicas"),
    ability("Sigilo", null),
    ability("Rayo", "Hechizos"),
    ability("Rareza", "Otra"),
  ];

  test("respeta el orden de las categorías, luego las sueltas y al final sin categoría", () => {
    const groups = groupAbilities(list, ["Técnicas", "Hechizos"], "");
    expect(groups.map((group) => group.category)).toEqual(["Técnicas", "Hechizos", "Otra", null]);
    expect(groups[1]?.abilities.map((a) => a.name)).toEqual(["Bóla de fuego", "Rayo"]);
  });

  test("la búsqueda ignora mayúsculas y tildes y no deja grupos vacíos", () => {
    const groups = groupAbilities(list, ["Técnicas", "Hechizos"], "BOLA");
    expect(groups).toHaveLength(1);
    expect(groups[0]?.category).toBe("Hechizos");
    expect(groups[0]?.abilities).toHaveLength(1);
  });
});

describe("abilityCategories", () => {
  test("no repite una categoría", () => {
    expect(abilityCategories(["A", "B"], ["B", "C"])).toEqual(["A", "B", "C"]);
  });
});

describe("resourceFieldsFromTargets", () => {
  test("saca los recursos de los máximos que un efecto puede cambiar", () => {
    const fields = resourceFieldsFromTargets([
      { key: "fuerza", label: "Fuerza", kind: "number" },
      { key: "vida_max", label: "Vida (máximo)", kind: "resource_max" },
      { key: "d20", label: "d20", kind: "dice" },
    ]);
    expect(fields.map((field) => [field.key, field.label, field.kind])).toEqual([
      ["vida", "Vida", "resource"],
    ]);
  });
});
