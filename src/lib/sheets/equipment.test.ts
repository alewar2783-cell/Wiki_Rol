import { describe, expect, it } from "vitest";
import type { EffectLine } from "./effects";
import { equipmentRows, shortText, splitSlots } from "./equipment";
import type { SheetItem } from "./inventory";

const item = (id: string, equipped: boolean, description = "") =>
  ({
    id,
    name: `Objeto ${id}`,
    equipped,
    description,
    types: [],
    slotKey: null,
  }) as unknown as SheetItem;
const line = (sourceId: string): EffectLine => ({
  id: `l-${sourceId}`,
  sourceKind: "item",
  sourceId,
  sourceName: null,
  target: "armadura",
  step: "sumar",
  value: 2,
  hidden: false,
  active: true,
});

describe("equipmentRows", () => {
  it("solo lo equipado, con su descripción y si da bonos", () => {
    const rows = equipmentRows(
      [item("a", true, "  Una capa pesada. "), item("b", false), item("c", true)],
      [line("a")],
    );
    expect(rows).toEqual([
      { itemId: "a", name: "Objeto a", description: "Una capa pesada.", hasBonus: true },
      { itemId: "c", name: "Objeto c", description: "", hasBonus: false },
    ]);
  });

  it("van de la cabeza a los pies, por su espacio o por su nombre", () => {
    const boots = { ...item("a", true), slotKey: "esp_botas" };
    const hat = { ...item("b", true), name: "Gorro de lana" };
    expect(equipmentRows([boots, hat], []).map((row) => row.itemId)).toEqual(["b", "a"]);
  });
});

describe("shortText", () => {
  it("deja lo corto como está", () => {
    expect(shortText("Hola  mundo")).toEqual({ text: "Hola mundo", cut: false });
  });
  it("corta lo largo en una palabra y avisa", () => {
    const long = "palabra ".repeat(30);
    const result = shortText(long, 40);
    expect(result.cut).toBe(true);
    expect(result.text.endsWith("palabra…")).toBe(true);
    expect(result.text.length).toBeLessThanOrEqual(41);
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
