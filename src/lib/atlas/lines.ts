import { drawingOf, type EditItem, markOf } from "./edit";
import { detailOf, type PieceName, widthOf } from "./pieces";
import { viaShape, zoneShape } from "./shapes";
import type { Atlas, AtlasMark } from "./types";

// Lo que en un mapa es una línea: caminos, bordes de zonas, calles y muros. Como en edit.ts, cada función devuelve otro atlas.

export type Point = [number, number];
/** Dónde cae cada mapa en el mundo. */
export type Frames = {
  scaleOf: (mapId: string) => number;
  toWorld: (mapId: string, point: Point) => Point;
  toMap: (mapId: string, world: Point) => Point;
};
type AtlasMap = Atlas["maps"][number];

const MAX_POINTS = 2000; // las que acepta la base por línea; en un camino, 200
const MAX_VIA = 200;
const round = (value: number) => Math.round(value * 10) / 10;
const rounded = ([x, y]: Point): Point => [round(x), round(y)];

const changeMap = (atlas: Atlas, mapId: string, change: (map: AtlasMap) => AtlasMap): Atlas => ({
  ...atlas,
  maps: atlas.maps.map((map) => (map.id === mapId ? change(map) : map)),
});
const mapOf = (atlas: Atlas, mapId: string) => atlas.maps.find((map) => map.id === mapId);
const withData = (mark: AtlasMark, data: AtlasMark["data"]): AtlasMark => ({
  ...mark,
  data: { ...mark.data, ...data },
});

/** Los puntos que se pueden mover. De un camino, solo los del medio: las puntas son lugares. Null si no es una línea. */
export function pointsOf(atlas: Atlas, item: EditItem): Point[] | null {
  const map = mapOf(atlas, item.mapId);
  if (!map) return null;
  if (item.kind === "mark") {
    const mark = markOf(atlas, item);
    return mark?.kind === "zone" ? (zoneShape.safeParse(mark.data).data?.puntos ?? null) : null;
  }
  if (item.kind === "relieve") return null;
  if (item.kind === "caminos") return viaShape.safeParse(map.roads[item.index]?.via).data ?? null;
  return drawingOf(map)?.[item.kind][item.index]?.puntos ?? null;
}

/** Con cuántos puntos sigue siendo lo que es. */
const fewest = (item: EditItem) => (item.kind === "mark" ? 3 : item.kind === "caminos" ? 0 : 2);

function withPoints(atlas: Atlas, item: EditItem, points: Point[]): Atlas {
  if (points.length < fewest(item)) return atlas;
  if (points.length > (item.kind === "caminos" ? MAX_VIA : MAX_POINTS)) return atlas;
  return changeMap(atlas, item.mapId, (map) => {
    if (item.kind === "mark") {
      const marks = map.marks.map((mark) =>
        mark.id === item.id ? withData(mark, { puntos: points }) : mark,
      );
      return { ...map, marks };
    }
    if (item.kind === "caminos") {
      const roads = map.roads.map((road, i) =>
        i === item.index ? { ...road, via: points } : road,
      );
      return { ...map, roads };
    }
    const drawing = drawingOf(map);
    if (!drawing || item.kind === "relieve") return map;
    const change = <T extends { puntos: Point[] }>(lines: T[]) =>
      lines.map((line, i) => (i === item.index ? { ...line, puntos: points } : line));
    return {
      ...map,
      drawing:
        item.kind === "calles"
          ? { ...drawing, calles: change(drawing.calles) }
          : { ...drawing, muros: change(drawing.muros) },
    };
  });
}

/** Lleva un punto a otro lado, o suma uno nuevo en ese lugar de la lista. */
export function movePoint(
  atlas: Atlas,
  item: EditItem,
  index: number,
  to: Point,
  added: boolean,
): Atlas {
  const points = pointsOf(atlas, item);
  return points
    ? withPoints(atlas, item, points.toSpliced(index, added ? 0 : 1, rounded(to)))
    : atlas;
}

/** ¿Es el borde de un mapa que está adentro de otro? */
const isBorder = (atlas: Atlas, markId: string) =>
  atlas.maps.some((map) => map.parent?.mark === markId);

/** Quita un punto. El borde de un mapa no: sus vecinos lo comparten, y quedaría un hueco. */
export function removePoint(atlas: Atlas, item: EditItem, index: number): Atlas {
  const points = pointsOf(atlas, item);
  if (!points || (item.kind === "mark" && isBorder(atlas, item.id))) return atlas;
  return withPoints(atlas, item, points.toSpliced(index, 1));
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const far = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** A cuánto queda un punto de un tramo. */
function toSegment(p: Point, a: Point, b: Point): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const along = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1);
  const t = Math.max(0, Math.min(1, along));
  return far(p, [a[0] + t * dx, a[1] + t * dy]);
}

/**
 * Tira del borde de una zona, como si fuera elástico: los puntos cercanos a `at` acompañan. Si es el borde de un mapa, los
 * vecinos se corren con él, para que no quede un hueco entre los dos. Todo va en unidades del mundo.
 */
export function stretchZone(
  atlas: Atlas,
  markId: string,
  at: Point,
  by: Point,
  radius: number,
  { toWorld, toMap }: Frames,
): Atlas {
  const border = isBorder(atlas, markId);
  let tooLong = false;
  const maps = atlas.maps.map((map) => {
    let changed = false;
    const marks = map.marks.map((mark) => {
      if (mark.kind !== "zone") return mark;
      if (mark.id !== markId && !(border && isBorder(atlas, mark.id))) return mark;
      const points = zoneShape
        .safeParse(mark.data)
        .data?.puntos.map((point) => toWorld(map.id, point));
      if (!points) return mark;
      // Cerca de donde se tira hacen falta más puntos, o el borde se movería de a tramos rectos
      const dense = points.flatMap((a, i): Point[] => {
        const b = points[(i + 1) % points.length]!;
        const steps =
          toSegment(at, a, b) < radius ? Math.min(60, Math.ceil(far(a, b) / (radius / 4))) : 1;
        return Array.from({ length: Math.max(1, steps) }, (_, j) => [
          a[0] + ((b[0] - a[0]) * j) / steps,
          a[1] + ((b[1] - a[1]) * j) / steps,
        ]);
      });
      if (!dense.some((point) => far(point, at) < radius)) return mark;
      if (dense.length > MAX_POINTS) tooLong = true;
      changed = true;
      const puntos = dense.map((point) => {
        const pull = 1 - smooth(Math.min(1, far(point, at) / radius));
        return rounded(toMap(map.id, [point[0] + by[0] * pull, point[1] + by[1] * pull]));
      });
      return withData(mark, { puntos });
    });
    return changed ? { ...map, marks } : map;
  });
  return tooLong ? atlas : { ...atlas, maps };
}

const NEW_ZONE_COLOR = "#9a5fd0";

/** Una zona nueva, con sus puntos en el mundo: nace oculta y sin página. */
export function addZone(
  atlas: Atlas,
  mapId: string,
  points: Point[],
  name: string,
  { toMap }: Frames,
): { atlas: Atlas; item: EditItem } | null {
  // Un mapa que nació de una zona dibuja solo la suya: lo que se marque adentro va en el de afuera
  let at = mapOf(atlas, mapId);
  while (at?.parent) {
    const { parent } = at;
    const outer = mapOf(atlas, parent.id);
    if (outer?.marks.find((mark) => mark.id === parent.mark)?.kind !== "zone") break;
    at = outer;
  }
  if (!at || points.length < 3 || points.length > MAX_POINTS) return null;
  const target = at.id;
  const id = crypto.randomUUID();
  const puntos = points.map((point) => rounded(toMap(target, point)));
  const data = { color: NEW_ZONE_COLOR, puntos };
  const mark = { id, kind: "zone" as const, name, page: null, shown: false, data };
  return {
    atlas: changeMap(atlas, target, (map) => ({ ...map, marks: [...map.marks, mark] })),
    item: { mapId: target, kind: "mark", id },
  };
}

export type Stop = { mapId: string; id: string };

/** Ese mapa y los que lo contienen, de adentro hacia afuera. */
function chainOf(atlas: Atlas, mapId: string): string[] {
  const chain: string[] = [];
  for (let at = mapOf(atlas, mapId); at; at = at.parent ? mapOf(atlas, at.parent.id) : undefined)
    chain.push(at.id);
  return chain;
}

/** El lugar, visto también desde los mapas de afuera hasta `outer`: ahí se dibuja con el tamaño que va en cada uno. */
function showIn(atlas: Atlas, { mapId, id }: Stop, outer: string, frames: Frames): Atlas {
  const chain = chainOf(atlas, mapId);
  return chain.slice(1, chain.indexOf(outer) + 1).reduce((now, next, i) => {
    const inner = mapOf(now, chain[i]!)!.marks.find((mark) => mark.id === id);
    const map = mapOf(now, next)!;
    if (!inner || map.marks.some((mark) => mark.id === id)) return now;
    const { x, y, pieza } = inner.data as { x: number; y: number; pieza: PieceName };
    const [px, py] = rounded(frames.toMap(next, frames.toWorld(chain[i]!, [x, y])));
    const ancho = Math.max(1, round(widthOf(pieza, detailOf(map, frames.scaleOf(next)))));
    const mark = withData(inner, { x: px, y: py, ancho });
    return changeMap(now, next, (one) => ({ ...one, marks: [...one.marks, mark] }));
  }, atlas);
}

/** Un camino entre dos lugares, que pasa por `via` (en el mundo). Va en el mapa más chico que contiene a los dos. */
export function addRoad(
  atlas: Atlas,
  from: Stop,
  to: Stop,
  via: Point[],
  frames: Frames,
): { atlas: Atlas; item: EditItem } | null {
  const others = chainOf(atlas, to.mapId);
  const mapId = chainOf(atlas, from.mapId).find((id) => others.includes(id));
  if (!mapId || from.id === to.id || via.length > MAX_VIA) return null;
  const road = {
    from: from.id,
    to: to.id,
    via: via.map((point) => rounded(frames.toMap(mapId, point))),
  };
  const both = [from, to].reduce((now, stop) => showIn(now, stop, mapId, frames), atlas);
  return {
    atlas: changeMap(both, mapId, (map) => ({ ...map, roads: [...map.roads, road] })),
    item: { mapId, kind: "caminos", index: mapOf(atlas, mapId)!.roads.length },
  };
}

const MAX_LINES = { calles: 500, muros: 200 };

/** Una calle o una muralla, con sus puntos en el mundo. */
export function addLine(
  atlas: Atlas,
  mapId: string,
  kind: "calles" | "muros",
  points: Point[],
  closed: boolean,
  size: number,
  { toMap, scaleOf }: Frames,
): { atlas: Atlas; item: EditItem } | null {
  const map = mapOf(atlas, mapId);
  const drawing = map && drawingOf(map);
  if (!drawing || points.length < 2 || points.length > MAX_POINTS) return null;
  if (drawing[kind].length >= MAX_LINES[kind]) return null;
  const puntos = points.map((point) => rounded(toMap(mapId, point)));
  const detail = detailOf(map, scaleOf(mapId)) * size;
  const next =
    kind === "calles"
      ? { ...drawing, calles: [...drawing.calles, { ancho: round(7 * detail), puntos }] }
      : {
          ...drawing,
          muros: [
            ...drawing.muros,
            {
              alto: round(9 * detail),
              torre: round(9.5 * detail),
              cerrado: closed && points.length > 2,
              puntos,
            },
          ],
        };
  return {
    atlas: changeMap(atlas, mapId, (one) => ({ ...one, drawing: next })),
    item: { mapId, kind, index: drawing[kind].length },
  };
}

/** De piedra gris, o como las murallas del castillo. */
export function styleWall(atlas: Atlas, item: EditItem, estilo: "piedra" | "castillo"): Atlas {
  if (item.kind !== "muros") return atlas;
  return changeMap(atlas, item.mapId, (map) => {
    const drawing = drawingOf(map);
    if (!drawing) return map;
    const muros = drawing.muros.map((wall, i) => (i === item.index ? { ...wall, estilo } : wall));
    return { ...map, drawing: { ...drawing, muros } };
  });
}

/** El mapa de afuera donde ese lugar todavía no está, si hay uno. */
export function furtherFor(atlas: Atlas, item: EditItem): string | null {
  const outer = mapOf(atlas, item.mapId)?.parent?.id;
  const mark = markOf(atlas, item);
  if (!outer || mark?.kind !== "place") return null;
  return mapOf(atlas, outer)?.marks.some((one) => one.id === mark.id) ? null : outer;
}
/** «Que se vea también de más lejos». */
export function showFurther(atlas: Atlas, item: EditItem, frames: Frames): Atlas {
  const outer = furtherFor(atlas, item);
  return outer && item.kind === "mark"
    ? showIn(atlas, { mapId: item.mapId, id: item.id }, outer, frames)
    : atlas;
}

/** Cambia el color de una zona, o si es tierra libre, en todos los mapas donde está. */
export function setZone(
  atlas: Atlas,
  markId: string,
  change: { color?: string; libre?: boolean },
): Atlas {
  const isIt = (mark: AtlasMark) => mark.id === markId && mark.kind === "zone";
  return {
    ...atlas,
    maps: atlas.maps.map((map) =>
      map.marks.some(isIt)
        ? { ...map, marks: map.marks.map((mark) => (isIt(mark) ? withData(mark, change) : mark)) }
        : map,
    ),
  };
}
