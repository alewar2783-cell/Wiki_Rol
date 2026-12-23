import { describe, expect, it } from "vitest";
import type { SheetCopy, SheetCopyAbility, SheetCopyField, SheetCopyItem } from "./own-copy";
import {
  changeText,
  checkUse,
  clashes,
  editChanges,
  recordChange,
  recordUse,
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
const chispa: SheetCopyAbility = {
  id: "chispa",
  name: "Chispa",
  category: null,
  level: 1,
  rangeText: null,
  usesMax: 3,
  usesCurrent: 2,
  recovery: "rest",
  isActive: false,
  costs: [
    { kind: "resource", key: "Maná", amount: 4 },
    { kind: "item", itemId: "cuerda", amount: 1 },
  ],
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
  abilities: [chispa],
  abilityPolicy: "warn",
} as unknown as SheetCopy;
const base = { account: "ana", sheet: "ficha", name: "Lyra", worldName: "Eldoria", path: "/f" };

let made = 0;
const wish = (
  rows: SheetChange[],
  what: Omit<Wish, "label" | "do"> & ({ add: number } | { set: unknown }),
  kind: Wish["do"] = "field",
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

  const use = (rows: SheetChange[], over: Partial<SheetChange> = {}) => {
    made += 1;
    const row = { ...base, id: `c${made}`, at: made, target: "chispa", part: "", label: "Chispa" };
    return recordUse(rows, copy, { ...row, do: "use", ...over });
  };
  const after = (rows: SheetChange[]) => {
    const { modules, items, abilities } = withChanges(copy, rows);
    return [
      modules[0]!.fields[1]!.value.current,
      items[0]!.quantity,
      abilities.find((one) => one.name === "Chispa")?.usesCurrent,
    ];
  };

  it("usar una habilidad gasta lo que cuesta, y no se usa si no alcanza o nadie aceptó quedar bajo 0", () => {
    const once = use([]);
    expect(once.map((row) => changeText(row))).toEqual(["Usaste Chispa"]);
    expect(after(once)).toEqual([1, 1, 1]);
    expect(checkUse(withChanges(copy, once), "chispa", {})).toEqual({
      ok: true,
      warn: "Maná quedaría en −3/10.",
    });
    expect(use(once)).toEqual(once);
    const twice = use(once, { confirm: true });
    expect(after(twice)).toEqual([-3, 0, 0]);
    expect(checkUse(withChanges(copy, twice), "chispa", {})).toEqual({
      ok: false,
      problem: "No quedan usos.",
    });
    const strict = { ...withChanges(copy, once), abilityPolicy: "block" as const };
    expect(checkUse(strict, "chispa", {})).toEqual({ ok: false, problem: "Falta 3 de Maná." });
    // El máximo que cuenta es el calculado, con fórmulas y efectos
    expect(checkUse(withChanges(copy, once), "chispa", { Maná: 3 }).ok).toBe(false);
  });

  it("lo que se cambia después de usarla no se junta con lo de antes", () => {
    const mana = { target: "Maná", part: "current" };
    const rows = wish(use(wish([], { ...mana, add: -1 })), { ...mana, set: 10 });
    expect(rows.map((row) => changeText(row))).toEqual(["Maná: −1", "Usaste Chispa", "Maná: +10"]);
    expect(after(rows)[0]).toBe(10);
  });

  it("borrarla después de usarla no devuelve lo gastado", () => {
    const gone = { ...added("x"), do: "delete-ability" as const, target: "chispa" };
    expect(after(recordChange(use([]), gone))).toEqual([1, 1, undefined]);
  });

  it("los usos: hasta el máximo, y sin máximo no hay nada que contar", () => {
    const uses = { target: "chispa", part: "usesCurrent" };
    const rows = wish([], { ...uses, add: 9 }, "ability");
    expect(rows.map((row) => changeText(row))).toEqual(["chispa (usos): +1"]);
    const none = wish(rows, { target: "chispa", part: "usesMax", set: null }, "ability");
    expect(none).toMatchObject([{ part: "usesMax", value: null, seen: 3 }]);
    expect(after(none)[2]).toBeNull();
  });

  it("una habilidad nueva: lo que se le edita va con ella, hasta que se usa", () => {
    const make = { ...added("bola", { usesMax: 3 }), do: "add-ability" as const, label: "Bola" };
    const uses = { target: "bola", part: "usesCurrent", add: -1 };
    const edited = wish([make], uses, "ability");
    expect(edited).toMatchObject([{ patch: { usesMax: 3, usesCurrent: 2 } }]);
    const rows = wish(use(edited, { target: "bola", label: "Bola" }), uses, "ability");
    expect(rows.map((row) => row.do)).toEqual(["add-ability", "use", "ability"]);
    expect(withChanges(copy, rows).abilities.at(-1)?.usesCurrent).toBe(0);
  });

  it("cada cuenta ve y cambia solo lo suyo", async () => {
    const { store, rows } = memoryRows([added("a"), { ...added("b"), account: "bruno" }]);
    expect(await editChanges("ana", () => [], store)).toEqual([]);
    expect([...rows.keys()]).toEqual(["b"]);
  });
});
