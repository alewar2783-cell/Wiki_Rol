import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import { changesBetween, drawingOf, duplicateItems } from "./edit";
import {
  addPieces,
  addPlace,
  crowdedMaps,
  detailOf,
  loosePiece,
  MIX_NAMES,
  MIXES,
  NEARLY_FULL,
  PIECE_NAMES,
  pickPiece,
  widthOf,
} from "./pieces";
import { atlasEditSchema, MAX_PIECES } from "./shapes";
import { type Atlas, atlasSchema } from "./types";

const MAP = "e1d00000-0000-4000-8000-000000000001";
const sample = (relieve: object[] = []): Atlas =>
  atlasSchema.parse({
    root: MAP,
    focus: MAP,
    gm: true,
    maps: [
      {
        id: MAP,
        name: "Mundo",
        ground: MAP,
        parent: null,
        drawing: { relieve },
        marks: [],
        roads: [],
      },
    ],
  });
const sign = (before: Atlas, after: Atlas) => {
  const { marks, maps } = changesBetween(before, after);
  return { marks, maps: maps.map((map) => ({ ...map, bases: [MAP], next: MAP })) };
};

describe("piezas", () => {
  it("avisa cuando a un mapa le queda poco lugar, y al duplicar no se pasa del tope", () => {
    const filled = (count: number) =>
      sample(Array.from({ length: count }, () => ({ pieza: "roble", x: 1, y: 1, ancho: 9 })));
    expect(crowdedMaps(filled(NEARLY_FULL - 1))).toEqual([]);
    expect(crowdedMaps(filled(NEARLY_FULL))).toEqual([
      { id: MAP, name: "Mundo", count: NEARLY_FULL },
    ]);

    const trees = [0, 1].map((index) => ({ mapId: MAP, kind: "relieve" as const, index }));
    const copy = duplicateItems(filled(MAX_PIECES - 1), trees, [5, 5], () => 1);
    expect(copy.items).toHaveLength(1);
    expect(crowdedMaps(copy.atlas)[0]!.count).toBe(MAX_PIECES);
    expect(duplicateItems(copy.atlas, trees, [5, 5], () => 1).items).toEqual([]);
  });

  it("todas tienen su nombre en español, y las mezclas solo usan piezas que existen", () => {
    expect(Object.keys(es.maps.atlas.edit.pieces).sort()).toEqual([...PIECE_NAMES].sort());
    for (const mix of MIX_NAMES) {
      for (const piece of Object.keys(MIXES[mix])) expect(PIECE_NAMES).toContain(piece);
    }
  });

  it("el tamaño sale de lo que el mapa ya tiene dibujado, o de cuánto se acerca", () => {
    const [empty] = sample().maps;
    expect(detailOf(empty!, 1)).toBe(1);
    expect(detailOf(empty!, 0.5)).toBe(2);
    expect(detailOf(empty!, 0.01)).toBe(3.3);
    const [drawn] = sample([
      { pieza: "casa", x: 1, y: 1, ancho: 48 },
      { pieza: "casa", x: 9, y: 9, ancho: 48 },
      { pieza: "pieza de otra versión", x: 5, y: 5, ancho: 900 },
    ]).maps;
    expect(detailOf(drawn!, 1)).toBe(4);
    expect(widthOf("roble", 4)).toBe(36);
  });

  it("el pincel elige según la proporción de la mezcla", () => {
    expect(pickPiece("mountains", () => 0)).toBe("monte");
    expect(pickPiece("mountains", () => 0.7)).toBe("monte");
    expect(pickPiece("mountains", () => 0.99)).toBe("roca");
  });

  it("lo pintado se guarda en la forma que espera la base", () => {
    const before = sample([{ pieza: "casa", x: 1, y: 1, ancho: 48 }]);
    const after = addPieces(before, new Map([[MAP, [loosePiece("roble", 10.123, 20, 9)]]]));
    expect(drawingOf(after.maps[0]!)!.relieve).toMatchObject([
      { pieza: "casa" },
      { pieza: "roble", x: 10.1, y: 20, ancho: 9 },
    ]);
    expect(atlasEditSchema.safeParse(sign(before, after)).error).toBeUndefined();
    expect(addPieces(before, new Map())).toBe(before);
  });

  it("un lugar puesto nace oculto, sin página y con su tipo", () => {
    const before = sample();
    const { atlas, item } = addPlace(before, MAP, "pueblo_nieve", "Lugar nuevo", [5, 6], 22);
    const [mark] = atlas.maps[0]!.marks;
    expect(item).toEqual({ mapId: MAP, kind: "mark", id: mark!.id });
    expect(mark).toMatchObject({ shown: false, page: null, data: { tipo: "pueblo", x: 5, y: 6 } });
    const edit = sign(before, atlas);
    expect(edit.marks).toMatchObject([{ id: mark!.id, kind: "place", name: "Lugar nuevo" }]);
    expect(atlasEditSchema.safeParse(edit).error).toBeUndefined();
  });
});
