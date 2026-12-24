import { describe, expect, it } from "vitest";
import { changesBetween, drawingOf, type EditItem, resizeItems } from "./edit";
import {
  addLine,
  addRoad,
  addZone,
  type Frames,
  furtherFor,
  movePoint,
  type Point,
  pointsOf,
  removePoint,
  setZone,
  showFurther,
  stretchZone,
  styleWall,
} from "./lines";
import { lookOf, setLook } from "./pieces";
import { atlasEditSchema } from "./shapes";
import { type Atlas, atlasSchema } from "./types";

const uuid = (n: number) => `e1d00000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [WORLD, EAST, WEST] = [uuid(1), uuid(2), uuid(3)];
const [EAST_ZONE, WEST_ZONE, LAKE] = [uuid(10), uuid(11), uuid(12)];
const [CITY, FARM, MILL] = [uuid(20), uuid(21), uuid(22)];

const base = { page: null, shown: true };
const place = (id: string, name: string, x: number, y: number) => ({
  ...base,
  id,
  name,
  kind: "place",
  data: { tipo: "pueblo", pieza: "pueblo", x, y, ancho: 20 },
});
const zone = (id: string, name: string, puntos: Point[]) => ({
  ...base,
  id,
  name,
  kind: "zone",
  data: { color: "#aa5500", puntos },
});
const map = (id: string, name: string, more: object) => ({
  id,
  name,
  ground: id,
  parent: null,
  drawing: {},
  marks: [],
  roads: [],
  ...more,
});

// Dos reinos pegados en x = 1000. Cada uno tiene su mapa, al doble de detalle, que empieza en su esquina
const west: Point[] = [
  [600, 200],
  [1000, 200],
  [1000, 800],
  [600, 800],
];
const east: Point[] = [
  [1000, 200],
  [1400, 200],
  [1400, 800],
  [1000, 800],
];
const inEast = ([x, y]: Point): Point => [(x - 1000) * 2, (y - 200) * 2];
const sample = (): Atlas =>
  atlasSchema.parse({
    root: WORLD,
    focus: WORLD,
    gm: true,
    maps: [
      map(WORLD, "Mundo", {
        marks: [
          zone(WEST_ZONE, "Oeste", west),
          zone(EAST_ZONE, "Este", east),
          zone(LAKE, "Lago", [
            [990, 300],
            [1100, 300],
            [1100, 400],
          ]),
          place(CITY, "Ciudad", 700, 500),
        ],
        drawing: {
          calles: [
            {
              ancho: 5,
              puntos: [
                [0, 0],
                [10, 0],
              ],
            },
          ],
        },
      }),
      map(EAST, "Este", {
        parent: { id: WORLD, mark: EAST_ZONE, x: 1500, y: 700, scale: 2 },
        marks: [
          zone(EAST_ZONE, "Este", east.map(inEast)),
          place(FARM, "Granja", 200, 200),
          place(MILL, "Molino", 400, 200),
        ],
      }),
      map(WEST, "Oeste", { parent: { id: WORLD, mark: WEST_ZONE, x: 500, y: 500, scale: 2 } }),
    ],
  });
const frames: Frames = {
  scaleOf: (id) => (id === WORLD ? 1 : 0.5),
  toWorld: (id, [x, y]) => (id === EAST ? [1000 + x / 2, 200 + y / 2] : [x, y]),
  toMap: (id, point) => (id === EAST ? inEast(point) : point),
};
const inMap = (atlas: Atlas, mapId: string) => atlas.maps.find((one) => one.id === mapId)!;
const border = (atlas: Atlas, mapId: string, id: string) =>
  pointsOf(atlas, { mapId, kind: "mark", id })!;
/** Lo que se mandaría a guardar tiene la forma que espera la base. */
const accepted = (before: Atlas, after: Atlas) => {
  const { marks, maps } = changesBetween(before, after);
  const edit = { marks, maps: maps.map((one) => ({ ...one, bases: [WORLD], next: WORLD })) };
  expect(atlasEditSchema.safeParse(edit).error).toBeUndefined();
  return edit;
};

describe("bordes", () => {
  it("estirar una frontera corre a los dos vecinos, también en el mapa de adentro", () => {
    const before = sample();
    const after = stretchZone(before, EAST_ZONE, [1000, 500], [40, 0], 95, frames);
    const reach = (points: Point[]) =>
      points.filter(([, y]) => Math.abs(y - 500) < 1).map(([x]) => Math.round(x));
    expect(reach(border(after, WORLD, EAST_ZONE))).toEqual([1040]);
    expect(reach(border(after, WORLD, WEST_ZONE))).toEqual([1040]);
    const inside = border(after, EAST, EAST_ZONE).map((point) => frames.toWorld(EAST, point));
    expect(reach(inside)).toEqual([1040]);
    // Lo lejano no se mueve, y una zona que no es un mapa tampoco
    expect(border(after, WORLD, EAST_ZONE)).toContainEqual([1400, 800]);
    expect(border(after, WORLD, LAKE)).toEqual(border(before, WORLD, LAKE));
    accepted(before, after);
  });

  it("una zona común se estira sola", () => {
    const before = sample();
    const after = stretchZone(before, LAKE, [1000, 300], [0, -30], 95, frames);
    expect(border(after, WORLD, LAKE)).not.toEqual(border(before, WORLD, LAKE));
    expect(border(after, WORLD, WEST_ZONE)).toEqual(west);
  });

  it("no se saca un punto de una frontera ni se deja una zona con dos", () => {
    const before = sample();
    expect(removePoint(before, { mapId: WORLD, kind: "mark", id: EAST_ZONE }, 0)).toBe(before);
    expect(removePoint(before, { mapId: WORLD, kind: "mark", id: LAKE }, 0)).toBe(before);
  });

  it("el color cambia en todos sus mapas", () => {
    const after = setZone(sample(), EAST_ZONE, { color: "#112233" });
    for (const id of [WORLD, EAST]) {
      const mark = inMap(after, id).marks.find((one) => one.id === EAST_ZONE);
      expect(mark!.data.color).toBe("#112233");
    }
  });

  it("lo que se marca adentro de un reino va en el mapa de afuera, que es donde se dibuja", () => {
    const before = sample();
    const points: Point[] = [
      [1100, 300],
      [1200, 300],
      [1200, 400],
    ];
    const placed = addZone(before, EAST, points, "Zona nueva", frames)!;
    expect(placed.item.mapId).toBe(WORLD);
    expect(pointsOf(placed.atlas, placed.item)).toEqual(points);
    expect(accepted(before, placed.atlas).marks).toMatchObject([{ kind: "zone" }]);
    expect(inMap(placed.atlas, WORLD).marks.at(-1)).toMatchObject({ shown: false, page: null });
  });
});

describe("caminos y calles", () => {
  it("entre dos lugares del mismo mapa queda en ese mapa", () => {
    const before = sample();
    const placed = addRoad(
      before,
      { mapId: EAST, id: FARM },
      { mapId: EAST, id: MILL },
      [[1150, 320]],
      frames,
    )!;
    expect(placed.item).toEqual({ mapId: EAST, kind: "caminos", index: 0 });
    expect(inMap(placed.atlas, EAST).roads).toEqual([{ from: FARM, to: MILL, via: [[300, 240]] }]);
    expect(inMap(placed.atlas, WORLD)).toBe(inMap(before, WORLD));
  });

  it("entre mapas distintos va en el de afuera, y el lugar de adentro aparece también ahí", () => {
    const before = sample();
    const placed = addRoad(
      before,
      { mapId: EAST, id: FARM },
      { mapId: WORLD, id: CITY },
      [],
      frames,
    )!;
    const world = inMap(placed.atlas, WORLD);
    expect(world.roads).toEqual([{ from: FARM, to: CITY, via: [] }]);
    expect(world.marks.at(-1)).toMatchObject({ id: FARM, data: { x: 1100, y: 300, ancho: 22 } });
    const edit = accepted(before, placed.atlas);
    expect(edit.marks).toEqual([]); // el lugar ya existía: solo se suma dónde está
  });

  it("de un lugar a sí mismo no hay camino", () => {
    const stop = { mapId: WORLD, id: CITY };
    expect(addRoad(sample(), stop, stop, [], frames)).toBeNull();
  });

  it("una muralla se cierra, se agranda y cambia de estilo", () => {
    const before = sample();
    const corners: Point[] = [
      [1100, 300],
      [1150, 300],
      [1150, 350],
    ];
    const placed = addLine(before, EAST, "muros", corners, true, 1, frames)!;
    const bigger = resizeItems(placed.atlas, [placed.item], 2);
    const after = styleWall(bigger, placed.item, "castillo");
    // En ese mapa todo se dibuja al doble: 9 y 9.5 son 18 y 19
    expect(drawingOf(inMap(placed.atlas, EAST))!.muros).toMatchObject([{ alto: 18, torre: 19 }]);
    expect(drawingOf(inMap(after, EAST))!.muros).toMatchObject([
      { alto: 36, torre: 38, cerrado: true, estilo: "castillo", puntos: corners.map(inEast) },
    ]);
    accepted(before, after);
    expect(addLine(before, EAST, "calles", corners.slice(0, 1), false, 1, frames)).toBeNull();
  });

  it("un lugar de adentro se puede ver también de más lejos, y cambiar de dibujo", () => {
    const before = sample();
    const farm: EditItem = { mapId: EAST, kind: "mark", id: FARM };
    expect(furtherFor(before, farm)).toBe(WORLD);
    const after = setLook(showFurther(before, farm, frames), farm, { pieza: "aldea", v: 3 });
    expect(furtherFor(after, farm)).toBeNull();
    expect(lookOf(after, farm)).toEqual({ pieza: "aldea", v: 3 });
    expect(lookOf(after, { ...farm, mapId: WORLD })).toEqual({ pieza: "pueblo" });
    accepted(before, after);
  });

  it("mueve, suma y quita puntos", () => {
    const street: EditItem = { mapId: WORLD, kind: "calles", index: 0 };
    const more = movePoint(sample(), street, 1, [5, 8], true);
    expect(pointsOf(more, street)).toEqual([
      [0, 0],
      [5, 8],
      [10, 0],
    ]);
    const moved = movePoint(more, street, 2, [20.04, 0], false);
    const fewer = removePoint(moved, street, 1);
    expect(pointsOf(fewer, street)).toEqual([
      [0, 0],
      [20, 0],
    ]);
    expect(removePoint(fewer, street, 0)).toBe(fewer);
    accepted(sample(), fewer);
  });
});
