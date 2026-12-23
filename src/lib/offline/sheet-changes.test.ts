import { describe, expect, it } from "vitest";
import type { SheetCopy, SheetCopyField, SheetCopyItem } from "./own-copy";
import {
  changeText,
  clashes,
  editChanges,
  recordChange,
  recordWish,
  removeChange,
  type SheetChange,
  type Wish,
  withChanges,
} from "./sheet-changes";
import { memoryRows } from "./unsent.fixture";

const field = (id: string, over: Partial<SheetCopyField>): SheetCopyField => ({
  id,
  key: id,
  label: id,
  kind: "number",
  value: {},
  formula: null,
  ...over,
});
const cuerda: SheetCopyItem = {
  id: "cuerda",
  name: "Cuerda",
  equipped: false,
  quantity: 2,
  uses: null,
  types: [],
  rarity: null,
  grade: null,
  slot: null,
  slotCost: 1,
  description: "",
  notes: [],
};
const copy = {
  id: "ficha",
  modules: [
    {
      id: "m",
      label: "Combate",
      group: "combat",
      fields: [
        field("Vida", { kind: "resource", value: { current: 3, max: 20 } }),
        field("Maná", { kind: "resource", value: { current: 5, max: 10 }, negative: true }),
        field("Oro", { coin: true, value: { number: 4 } }),
        field("Apodo", { kind: "text", value: { text: "Lince" } }),
      ],
    },
  ],
  items: [cuerda],
} as unknown as SheetCopy;
const base = { account: "ana", sheet: "ficha", name: "Lyra", worldName: "Eldoria", path: "/f" };

let made = 0;
const wish = (
  rows: SheetChange[],
  what: Omit<Wish, "label" | "do"> & ({ add: number } | { set: unknown }),
  kind: "field" | "item" = "field",
) => {
  made += 1;
  const full = { ...what, do: kind, label: what.target } as Wish;
  return recordWish(rows, copy, base, full, made, `c${made}`);
};
const life = { target: "Vida", part: "current" };
const added = (id: string, patch = {}): SheetChange => ({
  ...base,
  id,
  at: 0,
  do: "add-item",
  target: id,
  part: "",
  label: "Antorcha",
  patch,
});

describe("los cambios de la ficha sin conexión", () => {
  it("los números se anotan como diferencia, la que de verdad entró, y se juntan en una línea", () => {
    const hurt = wish([], { ...life, add: -5 });
    expect(hurt.map((row) => changeText(row))).toEqual(["Vida: −3"]);
    const healed = wish(hurt, { ...life, set: 2 });
    expect(healed.map((row) => row.delta)).toEqual([-1]);
    expect(wish(healed, { ...life, add: 1 })).toEqual([]); // volvió a como estaba
    expect(wish([], { target: "Maná", part: "current", add: -99 })[0]?.delta).toBe(-14); // hasta −9/10
    expect(wish([], { target: "Oro", part: "number", add: -9 })[0]?.delta).toBe(-4);
    expect(wish([], { ...life, add: 99 })[0]?.delta).toBe(17);
  });

  it("se suman a lo que haya ahora en la ficha", () => {
    const rows = wish([], { ...life, add: -2 });
    const web = structuredClone(copy);
    web.modules[0]!.fields[0]!.value.current = 6;
    expect(withChanges(web, rows).modules[0]!.fields[0]!.value.current).toBe(4);
    expect(clashes(web, rows[0]!)).toBe(false);
  });

  it("un texto recuerda lo que se vio: choca solo si en la web dice otra cosa", () => {
    const nick = { target: "Apodo", part: "text" };
    const rows = wish(wish([], { ...nick, set: "Zorro" }), { ...nick, set: "Búho" });
    expect(rows).toMatchObject([{ value: "Búho", seen: "Lince" }]);
    expect(clashes(copy, rows[0]!)).toBe(false);
    const web = structuredClone(copy);
    web.modules[0]!.fields[3]!.value.text = "Halcón";
    expect(clashes(web, rows[0]!)).toBe(true);
    expect(wish(rows, { ...nick, set: "Lince" })).toEqual([]);
  });

  it("editar algo recién agregado cambia lo que se agrega; equiparlo va aparte y lo nombra", () => {
    let rows = [added("nueva", { quantity: 2 })];
    rows = wish(rows, { target: "nueva", part: "quantity", add: 3 }, "item");
    rows = wish(rows, { target: "nueva", part: "equipped", set: true }, "item");
    rows = wish(rows, { target: "nueva", part: "name", set: "Farol" }, "item");
    expect(rows.map((row) => changeText(row))).toEqual([
      "Agregaste Farol × 5",
      "Farol (equipado): sí",
    ]);
    expect(withChanges(copy, rows).items.at(-1)).toMatchObject({
      id: "nueva",
      name: "Farol",
      quantity: 5,
      equipped: true,
    });
    expect(removeChange(rows, "nueva")).toEqual([]);
    const gone = { ...added("x"), do: "delete-item" as const, target: "nueva" };
    expect(recordChange(rows, gone)).toEqual([]);
  });

  it("lo que ya se confirmó no se toca: lo nuevo va en otra línea", () => {
    const sending = wish([], { ...life, add: -1 }).map((row) => ({
      ...row,
      state: "sending" as const,
    }));
    const rows = wish(sending, { ...life, add: -1 });
    expect(rows.map((row) => row.delta)).toEqual([-1, -1]);
    expect(withChanges(copy, rows).modules[0]!.fields[0]!.value.current).toBe(1);
  });

  it("cada cuenta ve y cambia solo lo suyo", async () => {
    const { store, rows } = memoryRows([added("a"), { ...added("b"), account: "bruno" }]);
    expect(await editChanges("ana", () => [], store)).toEqual([]);
    expect([...rows.keys()]).toEqual(["b"]);
  });
});
