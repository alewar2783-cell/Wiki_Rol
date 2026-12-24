import { readFileSync } from "node:fs";
import { join } from "node:path";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import kitPieces from "../../../scripts/mapas/kit/piezas.json";
import { engineId, toEngineData } from "./engine-data";
import { atlasGmInfoSchema, conceal, hiddenMapOf, reveal } from "./gm";
import { atlasPayloadSchema, readAtlasZip } from "./import";
import pieces from "./pieces.json";
import { searchMarks } from "./search";
import { type Atlas, atlasSchema } from "./types";

// El mundo inventado que viene con la herramienta: así, un cambio en su formato hace fallar esto y no la importación
const folder = join(process.cwd(), "scripts/mapas/mapas");
const json = (path: string) => JSON.parse(readFileSync(join(folder, path), "utf8"));
const names = ["mundo", "bosque", "ciudad"];
const example = () => ({
  version: 1,
  atlas: json("atlas.json"),
  mapas: Object.fromEntries(
    names.map((name) => [
      name,
      { receta: json(`${name}/receta.json`), islas: json(`${name}/islas.json`) },
    ]),
  ),
});
const image = strToU8("imagen");
const zip = (content: unknown, grounds = names) =>
  zipSync({
    "atlas.json": strToU8(JSON.stringify(content)),
    "islas/mundo-i1.webp": image,
    ...Object.fromEntries(grounds.map((name) => [`suelos/${name}.webp`, image])),
  });

describe("readAtlasZip", () => {
  const atlas = readAtlasZip(zip(example()))!;

  it("ordena los mapas de afuera hacia adentro, con lo que contiene a cada uno", () => {
    expect(atlas.maps.map((map) => [map.key, map.parent, map.mark])).toEqual([
      ["mundo", null, null],
      ["bosque", "mundo", "z:Reino del Bosque"],
      ["ciudad", "bosque", "p:c1"],
    ]);
  });

  it("un lugar visto en varios mapas es una sola marca", () => {
    const withCapital = atlas.maps.filter((map) => map.spots.some((spot) => spot.mark === "p:c1"));
    expect(withCapital.length).toBeGreaterThan(1);
    expect(atlas.marks.filter((mark) => mark.key === "p:c1")).toHaveLength(1);
  });

  it("no pasa la costa, los terrenos ni lo descubierto, y separa las islas", () => {
    const text = JSON.stringify(atlas.maps.map((map) => [map.drawing, map.spots]));
    expect(text).not.toMatch(/"(costa|terrenos|visto|enlace|agua)"/);
    expect(text).not.toContain("Isla escondida");
    expect(atlas.maps[0]!.islands.map((island) => island.mark)).toEqual(["i:mundo/i1"]);
  });

  it("lo que arma lo acepta la acción que lo guarda", () => {
    const id = "e1d00000-0000-4000-8000-000000000f91";
    const maps = atlas.maps.map((map) => ({ ...map, id, hash: "h" }));
    expect(atlasPayloadSchema.safeParse({ marks: atlas.marks, maps }).error).toBeUndefined();
  });

  it("rechaza lo que no es un atlas", () => {
    expect(readAtlasZip(strToU8("hola"))).toBeNull();
    expect(readAtlasZip(zip({}))).toBeNull();
    expect(readAtlasZip(zip(example(), ["mundo"]))).toBeNull(); // falta un suelo
    const loop = example();
    loop.atlas.mapas.mundo = { en: "ciudad", centro: [1, 1], escala: 2, lugar: "c1" };
    expect(readAtlasZip(zip(loop))).toBeNull();
    const orphan = example();
    orphan.atlas.mapas.bosque.zona = "No existe";
    expect(readAtlasZip(zip(orphan))).toBeNull(); // no se sabría quién lo ve
  });
});

const uuid = (n: number) => `e1d00000-0000-4000-8000-00000000000${n}`;
const place = { tipo: "pueblo", pieza: "pueblo", x: 10, y: 20, ancho: 30 };
const square = [
  [0, 0],
  [9, 0],
  [9, 9],
];
const sample: Atlas = atlasSchema.parse({
  root: uuid(1),
  focus: uuid(2),
  gm: false,
  maps: [
    {
      id: uuid(1),
      name: "Mundo",
      ground: uuid(8),
      parent: null,
      drawing: {},
      marks: [
        { id: uuid(3), kind: "place", name: "Río Hondo", page: null, shown: true, data: place },
        {
          id: uuid(4),
          kind: "zone",
          name: "Valle",
          page: null,
          shown: true,
          data: { color: "#3f8a58", puntos: square },
        },
        { id: uuid(5), kind: "place", name: "Roto", page: null, shown: true, data: {} },
      ],
      roads: [],
    },
    {
      id: uuid(2),
      name: "Valle",
      ground: uuid(9),
      parent: { id: uuid(1), mark: uuid(4), x: 5, y: 5, scale: 2 },
      drawing: {},
      marks: [
        { id: uuid(3), kind: "place", name: "Río Hondo", page: null, shown: true, data: place },
      ],
      roads: [],
    },
  ],
});

describe("lo que recibe el motor", () => {
  const data = toEngineData(sample);

  it("cuelga cada mapa de su zona y saltea lo que está roto", () => {
    expect(data.atlas.mapas[uuid(2)]).toEqual({
      en: uuid(1),
      centro: [5, 5],
      escala: 2,
      zona: uuid(4),
    });
    expect(data.mapas[uuid(1)]!.receta.lugares.map((one) => one.nombre)).toEqual(["Río Hondo"]);
  });

  it("los ids tienen la forma con que el motor reconoce un mismo lugar en varios mapas", () => {
    expect(engineId(uuid(3))).toMatch(/^n[a-z0-9]{6,}$/);
  });

  it("pieces.json tiene los mismos dibujos que la herramienta", () => {
    type Piece = { categoria: string; archivos: (string | { f: string })[] };
    const files = (all: Record<string, Piece>) =>
      Object.values(all)
        .flatMap(({ categoria, archivos }) =>
          archivos.map((one) => `${categoria}: ${typeof one === "string" ? one : one.f}`),
        )
        .sort();
    expect(files(pieces)).toEqual(files(kitPieces));
  });
});

describe("searchMarks", () => {
  it("busca sin tildes ni mayúsculas y no repite", () => {
    expect(searchMarks(sample, "rio").map((one) => [one.mapId, one.mark.name])).toEqual([
      [uuid(1), "Río Hondo"],
    ]);
    expect(searchMarks(sample, " ")).toEqual([]);
  });
});

describe("descubrir", () => {
  const mine = uuid(6);
  const other = uuid(7);
  const custom = (...visibleTo: string[]) => ({ visibility: "custom" as const, visibleTo });

  it("suma y quita una partida sin tocar a las demás", () => {
    expect(reveal({ visibility: "gm", visibleTo: [] }, mine)).toEqual(custom(mine));
    expect(reveal(custom(other), mine)).toEqual(custom(other, mine));
    expect(conceal(custom(other, mine), mine)).toEqual(custom(other));
  });

  it("sin nadie más vuelve a estar oculto, y lo que ven todos no cambia", () => {
    expect(conceal(custom(mine), mine)).toEqual({ visibility: "gm", visibleTo: [] });
    const all = { visibility: "all" as const, visibleTo: [] };
    expect(reveal(all, mine)).toEqual(all);
    expect(conceal(all, mine)).toEqual(all);
  });

  it("avisa si ningún mapa donde está el lugar se ve", () => {
    const info = (world: boolean, valley: boolean) =>
      atlasGmInfoSchema.parse({
        marks: {},
        maps: {
          [uuid(1)]: { mark: null, visibility: "gm", visibleTo: [], seen: world },
          [uuid(2)]: { mark: uuid(4), visibility: "private", visibleTo: [], seen: valley },
        },
      });
    expect(hiddenMapOf(sample, info(false, false), uuid(3))).toBe("Mundo");
    expect(hiddenMapOf(sample, info(false, true), uuid(3))).toBeNull();
    expect(hiddenMapOf(sample, info(true, false), uuid(4))).toBeNull();
  });
});
