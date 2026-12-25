import { type AtlasEdit, drawingShape, MAX_PIECES, viaShape } from "./shapes";
import type { Atlas, AtlasMark } from "./types";

// Lo que hace el editor de mapas, sin pantalla: cada función recibe un atlas y devuelve otro. Lo que no cambia sigue siendo
// el mismo objeto; de eso dependen «Deshacer», que guarda atlas enteros, y saber qué mapas hay que mandar a guardar.
//
// Un lugar es uno solo aunque se vea en varios mapas: moverlo, renombrarlo o quitarlo vale para todos.

/** Algo elegido: una marca, por su id, o un trazo del dibujo, por su lugar en la lista de ese mapa. */
export type EditItem =
  | { mapId: string; kind: "mark"; id: string }
  | { mapId: string; kind: "relieve" | "calles" | "muros" | "caminos"; index: number };

type AtlasMap = Atlas["maps"][number];
type Drawing = AtlasEdit["maps"][number]["drawing"] & object;
type Vector = readonly [number, number];
/** Cuánto mide en el mundo una unidad de ese mapa. */
export type ScaleOf = (mapId: string) => number;

const round = (value: number) => Math.round(value * 10) / 10;
export const sameItem = (a: EditItem, b: EditItem) =>
  a.kind === "mark" && b.kind === "mark"
    ? a.id === b.id
    : a.kind === b.kind &&
      a.mapId === b.mapId &&
      "index" in a &&
      "index" in b &&
      a.index === b.index;

const parsed = new WeakMap<object, Drawing | null>();
/** El dibujo de un mapa, o null si no tiene la forma esperada: ese no se dibuja ni se toca. */
export function drawingOf(map: AtlasMap): Drawing | null {
  let drawing = parsed.get(map.drawing);
  if (drawing === undefined) {
    drawing = drawingShape.safeParse(map.drawing).data ?? null;
    parsed.set(map.drawing, drawing);
    if (drawing) parsed.set(drawing, drawing);
  }
  return drawing;
}

export function markOf(atlas: Atlas, item: EditItem): AtlasMark | undefined {
  if (item.kind !== "mark") return undefined;
  const at = atlas.maps.find((map) => map.id === item.mapId);
  return at?.marks.find((mark) => mark.id === item.id);
}

/** Lo que contiene a otro mapa no se quita: ese mapa quedaría suelto. */
export const holdsMap = (atlas: Atlas, markId: string) =>
  atlas.maps.some((map) => map.parent?.mark === markId);

const changeMaps = (atlas: Atlas, change: (map: AtlasMap) => AtlasMap): Atlas => {
  const maps = atlas.maps.map(change);
  return maps.some((map, i) => map !== atlas.maps[i]) ? { ...atlas, maps } : atlas;
};
const markIds = (items: readonly EditItem[]) =>
  new Set(items.flatMap((item) => (item.kind === "mark" ? [item.id] : [])));
const indexes = (items: readonly EditItem[], mapId: string, kind: EditItem["kind"]) =>
  new Set(
    items.flatMap((item) =>
      item.kind === kind && item.mapId === mapId && "index" in item ? [item.index] : [],
    ),
  );

/** ¿Se arrastra entero? Los lugares y las piezas sueltas; un borde, una calle o un muro no. */
export const isLoose = (atlas: Atlas, item: EditItem) =>
  item.kind === "relieve" || markOf(atlas, item)?.kind === "place";

/** Mueve lugares y piezas. `by` va en unidades del mundo: el mismo lugar se corre lo mismo en todos sus mapas. */
export function moveItems(
  atlas: Atlas,
  items: readonly EditItem[],
  by: Vector,
  scaleOf: ScaleOf,
): Atlas {
  const ids = markIds(items);
  return changeMaps(atlas, (map) => {
    const scale = scaleOf(map.id);
    const [dx, dy] = [by[0] / scale, by[1] / scale];
    const moved = new Set<string>();
    const marks = map.marks.map((mark) => {
      const { x, y } = mark.data;
      if (mark.kind !== "place" || !ids.has(mark.id)) return mark;
      if (typeof x !== "number" || typeof y !== "number") return mark;
      moved.add(mark.id);
      return { ...mark, data: { ...mark.data, x: round(x + dx), y: round(y + dy) } };
    });
    // Las curvas de sus caminos acompañan: más, cuanto más cerca de la punta que se movió
    const roads = map.roads.map((road) => {
      const [from, to] = [moved.has(road.from), moved.has(road.to)];
      const via = from || to ? viaShape.safeParse(road.via).data : undefined;
      if (!via?.length) return road;
      return {
        ...road,
        via: via.map(([x, y], i) => {
          const along = (i + 1) / (via.length + 1);
          const pull = (from ? 1 - along : 0) + (to ? along : 0);
          return [round(x + dx * pull), round(y + dy * pull)];
        }),
      };
    });
    const pieces = indexes(items, map.id, "relieve");
    const drawing = pieces.size > 0 ? drawingOf(map) : null;
    if (moved.size === 0 && !drawing) return map;
    return {
      ...map,
      ...(moved.size > 0 && { marks, roads }),
      ...(drawing && {
        drawing: {
          ...drawing,
          relieve: drawing.relieve.map((piece, i) =>
            pieces.has(i) ? { ...piece, x: round(piece.x + dx), y: round(piece.y + dy) } : piece,
          ),
        },
      }),
    };
  });
}

const resized = (width: number, factor: number) => Math.max(1, round(width * factor));

/** Agranda o achica: también el ancho de una calle y la altura de un muro. El tamaño de un lugar es propio de cada mapa. */
export function resizeItems(atlas: Atlas, items: readonly EditItem[], factor: number): Atlas {
  return changeMaps(atlas, (map) => {
    const ids = markIds(items.filter((item) => item.mapId === map.id));
    const pieces = indexes(items, map.id, "relieve");
    const streets = indexes(items, map.id, "calles");
    const walls = indexes(items, map.id, "muros");
    const drawing = pieces.size + streets.size + walls.size > 0 ? drawingOf(map) : null;
    if (ids.size === 0 && !drawing) return map;
    return {
      ...map,
      marks: map.marks.map((mark) =>
        mark.kind === "place" && ids.has(mark.id) && typeof mark.data.ancho === "number"
          ? { ...mark, data: { ...mark.data, ancho: resized(mark.data.ancho, factor) } }
          : mark,
      ),
      ...(drawing && {
        drawing: {
          ...drawing,
          relieve: drawing.relieve.map((piece, i) =>
            pieces.has(i) ? { ...piece, ancho: resized(piece.ancho, factor) } : piece,
          ),
          calles: drawing.calles.map((street, i) =>
            streets.has(i) ? { ...street, ancho: resized(street.ancho, factor) } : street,
          ),
          muros: drawing.muros.map((wall, i) =>
            walls.has(i)
              ? {
                  ...wall,
                  // (sin decirlo, el motor usa 36 y 38)
                  alto: resized(wall.alto ?? 36, factor),
                  torre: resized(wall.torre ?? 38, factor),
                }
              : wall,
          ),
        },
      }),
    };
  });
}

/** Una copia de cada lugar y de cada pieza, corrida `by`. Los lugares copiados son nuevos: ocultos y sin página. */
export function duplicateItems(
  atlas: Atlas,
  items: readonly EditItem[],
  by: Vector,
  scaleOf: ScaleOf,
): { atlas: Atlas; items: EditItem[] } {
  const copies: EditItem[] = [];
  const next = changeMaps(atlas, (map) => {
    const ids = markIds(items.filter((item) => item.mapId === map.id));
    const pieces = indexes(items, map.id, "relieve");
    const marks = map.marks
      .filter((mark) => mark.kind === "place" && ids.has(mark.id))
      .map((mark) => ({ ...mark, id: crypto.randomUUID(), page: null, shown: false }));
    const drawing = pieces.size > 0 ? drawingOf(map) : null;
    if (marks.length === 0 && !drawing) return map;
    for (const { id } of marks) copies.push({ mapId: map.id, kind: "mark", id });
    const room = Math.max(0, MAX_PIECES - (drawing?.relieve.length ?? 0));
    const added = drawing?.relieve.filter((_, i) => pieces.has(i)).slice(0, room) ?? [];
    added.forEach((_, i) =>
      copies.push({ mapId: map.id, kind: "relieve", index: drawing!.relieve.length + i }),
    );
    return {
      ...map,
      marks: [...map.marks, ...marks],
      ...(drawing && { drawing: { ...drawing, relieve: [...drawing.relieve, ...added] } }),
    };
  });
  return { atlas: moveItems(next, copies, by, scaleOf), items: copies };
}

/** Quita lo elegido, con los caminos que llegaban. Las islas y lo que tiene un mapa adentro se quedan. */
export function removeItems(atlas: Atlas, items: readonly EditItem[]): Atlas {
  const ids = markIds(items);
  for (const id of ids) if (holdsMap(atlas, id)) ids.delete(id);
  return changeMaps(atlas, (map) => {
    const marks = map.marks.filter((mark) => mark.kind === "island" || !ids.has(mark.id));
    const roadsOut = indexes(items, map.id, "caminos");
    const gone = new Set(map.marks.filter((mark) => !marks.includes(mark)).map((mark) => mark.id));
    const roads = map.roads.filter(
      (road, i) => !roadsOut.has(i) && !gone.has(road.from) && !gone.has(road.to),
    );
    const [pieces, streets, walls] = (["relieve", "calles", "muros"] as const).map((kind) =>
      indexes(items, map.id, kind),
    ) as [Set<number>, Set<number>, Set<number>];
    const drawing = pieces.size + streets.size + walls.size > 0 ? drawingOf(map) : null;
    if (gone.size === 0 && roads.length === map.roads.length && !drawing) return map;
    return {
      ...map,
      ...(gone.size > 0 && { marks }),
      ...(roads.length < map.roads.length && { roads }),
      ...(drawing && {
        drawing: {
          ...drawing,
          relieve: drawing.relieve.filter((_, i) => !pieces.has(i)),
          calles: drawing.calles.filter((_, i) => !streets.has(i)),
          muros: drawing.muros.filter((_, i) => !walls.has(i)),
        },
      }),
    };
  });
}

/** Cambia el nombre de una marca. Con página, el nombre que se ve es el de la página: esa no cambia. */
export function renameMark(atlas: Atlas, markId: string, name: string): Atlas {
  const clean = name.trim().slice(0, 120);
  const changes = (mark: AtlasMark) =>
    mark.id === markId && !mark.page && clean !== "" && mark.name !== clean;
  return changeMaps(atlas, (map) =>
    map.marks.some(changes)
      ? {
          ...map,
          marks: map.marks.map((mark) => (changes(mark) ? { ...mark, name: clean } : mark)),
        }
      : map,
  );
}

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

export type AtlasChanges = {
  marks: AtlasEdit["marks"];
  maps: Omit<AtlasEdit["maps"][number], "bases" | "next">[];
};

/** Qué hay que guardar para pasar de un atlas a otro: solo los mapas y las marcas que cambiaron. */
export function changesBetween(before: Atlas, after: Atlas): AtlasChanges {
  const names = new Map(
    before.maps.flatMap((map) => map.marks.map((mark) => [mark.id, mark.name] as const)),
  );
  const marks = new Map<string, AtlasEdit["marks"][number]>();
  const maps = after.maps.flatMap((map) => {
    const old = before.maps.find((one) => one.id === map.id);
    if (!old || old === map) return [];
    const oldMarks = new Map(old.marks.map((mark) => [mark.id, mark]));
    let touched = false;
    const spots: AtlasChanges["maps"][number]["spots"] = [];
    for (const mark of map.marks) {
      const was = oldMarks.get(mark.id);
      if (was === mark) continue;
      if (names.get(mark.id) !== mark.name) {
        // El nombre cuenta como un cambio del mapa: así una importación también lo respeta
        touched = true;
        const { id, kind, name } = mark;
        marks.set(id, { id, kind, name, rename: !mark.page });
      }
      if (mark.kind !== "island" && !same(was?.data, mark.data)) {
        spots.push({ mark: mark.id, data: mark.data as (typeof spots)[number]["data"] });
      }
    }
    const kept = new Set(map.marks.map((mark) => mark.id));
    const gone = old.marks.flatMap((mark) =>
      mark.kind !== "island" && !kept.has(mark.id) ? [mark.id] : [],
    );
    const drawing = same(old.drawing, map.drawing) ? null : drawingOf(map);
    const roads = same(old.roads, map.roads)
      ? null
      : (map.roads as AtlasEdit["maps"][number]["roads"]);
    if (!touched && spots.length === 0 && gone.length === 0 && !drawing && !roads) return [];
    return [{ id: map.id, spots, gone, ...(drawing && { drawing }), ...(roads && { roads }) }];
  });
  return { marks: [...marks.values()], maps };
}

/**
 * Lo mío sobre lo último que hay guardado: los mapas que cambié quedan como los tengo; los demás, como están ahora. El
 * suelo, las islas y dónde encaja cada mapa no se editan acá: siempre son los guardados.
 */
export function rebase(base: Atlas, mine: Atlas, fresh: Atlas): Atlas {
  return changeMaps(fresh, (map) => {
    const own = mine.maps.find((one) => one.id === map.id);
    if (!own || own === base.maps.find((one) => one.id === map.id)) return map;
    const islands = map.marks.filter((mark) => mark.kind === "island");
    return {
      ...map,
      drawing: own.drawing,
      roads: own.roads,
      marks: [...own.marks.filter((mark) => mark.kind !== "island"), ...islands],
    };
  });
}
