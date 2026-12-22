import { describe, expect, it } from "vitest";

import { galleryOf, NO_FILTERS } from "./gallery";
import { factoryRows } from "./factory";
import { dataOf, pieceDataSchemas, pieceFromRow, recipeSchema, toSaved } from "./schema";
import { factoryLibrary, keyed, recipeOf, testId } from "./test-library";
import { DEFAULT_PARTY, emptyRecipe } from "./types";

const lib = factoryLibrary();

describe("la base de fábrica", () => {
  it("es chica y está completa", () => {
    const sizes = Object.fromEntries(
      Object.entries(lib).map(([kind, list]) => [kind, list.length]),
    );
    expect(sizes).toEqual({
      species: 20,
      modifier: 16,
      gear: 6,
      material: 4,
      ability: 12,
      type: 5,
      group: 4,
    });
  });

  it("no repite lo que ya está: ni por clave ni por nombre", () => {
    const first = factoryRows([], testId);
    expect(factoryRows(first, testId)).toEqual([]);
    const kept = first.filter((row) => row.base_key !== "esqueleto");
    const own = { id: testId(), kind: "type", name: "no MUERTOS", base_key: null, position: "a9" };
    const types = kept.filter((row) => row.base_key !== "no-muertos");
    const again = factoryRows([...types, own], testId);
    expect(again.map((row) => row.name)).toEqual(["Esqueleto"]);
    expect(again[0]!.data).toMatchObject({ typeId: own.id });
    expect(again[0]!.position > kept.at(-1)!.position).toBe(true);
  });
});

describe("lo guardado", () => {
  const skeleton = keyed(lib, "species", "esqueleto");
  const row = {
    id: skeleton.id,
    kind: "species",
    name: "Esqueleto",
    data: dataOf(skeleton) as unknown,
    base_key: "esqueleto",
    starred: false,
    hidden: false,
    position: skeleton.position,
  };

  it("va y vuelve igual", () => {
    expect(pieceFromRow(row)).toEqual(skeleton);
  });

  it("lo que no se entiende se saltea", () => {
    expect(pieceFromRow({ ...row, kind: "otra" })).toBeNull();
    expect(pieceFromRow({ ...row, data: { gender: "x" } })).toBeNull();
    expect(toSaved([{ id: "1", kind: "combo", name: "", data: {}, position: "a0" }])).toEqual({
      combos: [],
      groups: [],
    });
  });

  it("rechaza números fuera de lugar, campos de más y repetidos", () => {
    const { species, gear } = pieceDataSchemas;
    const data = dataOf(skeleton);
    expect(species.safeParse({ ...data, stats: { ...data.stats, hp: 0 } }).success).toBe(false);
    expect(species.safeParse({ ...data, stats: { ...data.stats, v: 1001 } }).success).toBe(false);
    expect(species.safeParse({ ...data, secreto: 1 }).success).toBe(false);
    const mul = [{ stat: "hp", op: "mul", value: 2 }];
    expect(gear.safeParse({ changes: mul }).success).toBe(false);
    const twice = [skeleton.id, skeleton.id];
    expect(recipeSchema.safeParse({ ...emptyRecipe(), mods: twice }).success).toBe(false);
    expect(recipeSchema.safeParse(recipeOf(lib, "orco", ["jefe"])).success).toBe(true);
  });
});

describe("la galería", () => {
  const names = (filters: Partial<typeof NO_FILTERS>, from = lib) =>
    galleryOf(from, { ...NO_FILTERS, ...filters }, DEFAULT_PARTY, {
      [keyed(lib, "species", "troll").id]: 5,
    }).species.map((one) => one.name);

  it("filtra por tipo, texto, favoritas y origen", () => {
    expect(names({ typeId: keyed(lib, "type", "gigantes").id })).toEqual(["Ogro", "Troll"]);
    expect(names({ text: "3 esqueletos gigantes" })).toEqual(["Esqueleto"]);
    expect(names({ text: "bestias" })).toHaveLength(4);
    expect(names({ typeId: "none" })).toEqual([]);
    expect(names({ starred: true })).toEqual([]);
    expect(names({ origin: "mine" })).toEqual([]);
    expect(names({ origin: "base" })).toHaveLength(20);
    const hidden = { ...lib, species: lib.species.map((one) => ({ ...one, hidden: true })) };
    expect(names({}, hidden)).toEqual([]);
  });

  it("ordena por nombre, dificultad o uso", () => {
    expect(names({})[0]).toBe("Araña");
    expect(names({ sort: "recent" })[0]).toBe("Troll");
    expect(names({ sort: "difficulty" }).at(-1)).toBe("Dragón");
  });

  it("cuenta por dificultad sin mirar ese mismo filtro", () => {
    const { counts, species } = galleryOf(
      lib,
      { ...NO_FILTERS, difficulty: "even" },
      DEFAULT_PARTY,
      {},
    );
    expect(counts.easy + counts.even + counts.hard + counts.deadly).toBe(20);
    expect(species).toHaveLength(counts.even);
  });
});
