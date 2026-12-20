import { describe, expect, it } from "vitest";
import { defaultEffectRecipe } from "./effects-recipe";
import type { EffectLine } from "./effects";
import { effectText, equipmentRows, splitSlots } from "./equipment";
import type { SheetItem } from "./inventory";

const targets = [{ key: "armadura", label: "Armadura", kind: "number" as const }];
const recipe = defaultEffectRecipe();
const item = (id: string, equipped: boolean) =>
  ({ id, name: `Objeto ${id}`, equipped }) as SheetItem;
const line = (sourceId: string, over: Partial<EffectLine> = {}): EffectLine => ({
  id: `l-${sourceId}`,
  sourceKind: "item",
  sourceId,
  sourceName: null,
  target: "armadura",
  step: "sumar",
  value: 2,
  hidden: false,
  active: true,
  ...over,
});

describe("effectText", () => {
  it("junta paso, número y valor con coma decimal", () => {
    expect(effectText({ target: "armadura", step: "sumar", value: 1.5 }, targets, recipe)).toBe(
      "Sumar Armadura 1,5",
    );
  });
  it("si no conoce el número o el paso, muestra la clave", () => {
    expect(effectText({ target: "x", step: "y", value: 3 }, targets, recipe)).toBe("y x 3");
  });
});

describe("equipmentRows", () => {
  it("solo lo equipado, con sus efectos y sin los de otros orígenes", () => {
    const rows = equipmentRows(
      [item("a", true), item("b", false), item("c", true)],
      [line("a"), line("b"), line("a", { hidden: true }), line("z", { sourceKind: "status" })],
      targets,
      recipe,
    );
    expect(rows.map((row) => row.itemId)).toEqual(["a", "c"]);
    expect(rows[0]?.effects).toEqual([
      { text: "Sumar Armadura 2", hidden: false },
      { text: "Sumar Armadura 2", hidden: true },
    ]);
    expect(rows[1]?.effects).toEqual([]);
  });
});

describe("splitSlots", () => {
  it("separa los espacios con algo de los libres", () => {
    const slots = [
      { used: 1, items: [1] },
      { used: 0, items: [] },
    ];
    const { filled, free } = splitSlots(slots);
    expect(filled).toEqual([slots[0]]);
    expect(free).toEqual([slots[1]]);
  });
});
