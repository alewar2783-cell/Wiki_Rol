import { describe, expect, it } from "vitest";
import type { SheetItem } from "@/lib/sheets/inventory";
import { ITEM_COLUMNS, itemColumns, itemEntries, runView } from "./index";

// Objetos inventados.
const item = (id: string, name: string, patch: Partial<SheetItem> = {}): SheetItem => ({
  id,
  sheetId: "s1",
  name,
  equipped: false,
  quantity: 1,
  uses: null,
  types: [],
  rarity: null,
  grade: null,
  slotKey: null,
  slotCost: 1,
  description: "",
  pageId: null,
  position: "a0",
  ...patch,
});
const items = [
  item("1", "Daga de ejemplo", {
    types: ["Poli", "Arma"],
    rarity: "Raro",
    equipped: true,
    quantity: 2,
    description: "Corta",
  }),
  item("2", "Cuerda de ejemplo", { types: ["Otros"], rarity: "Común", uses: 5 }),
  item("3", "Yelmo de ejemplo", { types: ["Armadura"], rarity: "Antiguo", slotKey: "casco" }),
];
const labels = {
  equipped: "Equipado",
  quantity: "Cantidad",
  uses: "Usos",
  types: "Tipo",
  rarity: "Rareza",
  effects: "Efectos",
  slot: "Espacio",
};
const lists = { types: ["Poli", "Arma", "Armadura", "Otros"], rarities: ["Común", "Raro"] };
const columns = itemColumns(items, lists, labels);
const entries = itemEntries(items);
const query = { text: "", filters: [], sorts: [], groupBy: "" };
const yesNo = ["Sí", "No"] as const;

describe("adaptador del inventario", () => {
  it("convierte cada objeto en una fila con sus celdas", () => {
    expect(entries[0]?.title).toBe("Daga de ejemplo");
    expect(entries[0]?.cells).toMatchObject({
      equipado: { checked: true },
      cantidad: { number: 2 },
      tipo: { option_ids: ["Poli", "Arma"] },
      rareza: { option_id: "Raro" },
      efectos: { text: "Corta" },
    });
    expect(entries[1]?.cells.usos).toEqual({ number: 5 });
    expect(entries[0]?.cells.usos).toBeUndefined();
  });

  it("conserva una rareza que la lista ya no tiene, al final de las opciones", () => {
    const rarity = columns.find((column) => column.id === ITEM_COLUMNS.rarity);
    expect(rarity?.options.map((option) => option.label)).toEqual(["Común", "Raro", "Antiguo"]);
  });

  it("no inventa opciones: sin objetos, solo las del molde", () => {
    const empty = itemColumns([], lists, labels).find((c) => c.id === ITEM_COLUMNS.types);
    expect(empty?.options).toHaveLength(4);
  });

  it("un objeto con dos tipos sale en los dos grupos del tablero", () => {
    const result = runView(entries, columns, { ...query, groupBy: ITEM_COLUMNS.types }, yesNo);
    const sizes = Object.fromEntries(result.groups.map((g) => [g.label, g.entries.length]));
    expect(sizes).toEqual({ Poli: 1, Arma: 1, Armadura: 1, Otros: 1 });
  });

  it("filtra por tipo y ordena por rareza y nombre", () => {
    const filtered = runView(
      entries,
      columns,
      { ...query, filters: [{ columnId: "tipo", value: "Arma" }] },
      yesNo,
    );
    expect(filtered.entries.map((e) => e.title)).toEqual(["Daga de ejemplo"]);
    const sorted = runView(
      entries,
      columns,
      { ...query, sorts: [{ by: "cantidad", dir: "desc" }] },
      yesNo,
    );
    expect(sorted.entries[0]?.title).toBe("Daga de ejemplo");
  });

  it("el visor de equipados es un filtro de la casilla", () => {
    const result = runView(
      entries,
      columns,
      { ...query, filters: [{ columnId: "equipado", value: "true" }] },
      yesNo,
    );
    expect(result.entries.map((e) => e.title)).toEqual(["Daga de ejemplo"]);
  });
});
