import {
  aTrazo,
  curva,
  type EngineHit,
  type EnginePiece,
  type EnginePlace,
  H,
  type Motor,
  type Point,
  W,
} from "../../../scripts/mapas/kit/atlas/motor.js";
import { type EditItem, isLoose, moveItems, removeItems, sameItem, type ScaleOf } from "./edit";
import { engineId, markIdOf } from "./engine-data";
import {
  addLine,
  addRoad,
  addZone,
  type Frames,
  movePoint,
  pointsOf,
  removePoint,
  type Stop,
  stretchZone,
} from "./lines";
import {
  addPieces,
  addPlace,
  detailOf,
  kindOf,
  type LoosePiece,
  loosePiece,
  type MixName,
  pickPiece,
  type PieceName,
  widthOf,
} from "./pieces";
import type { Atlas } from "./types";
import type { AtlasTool, Gesture, Stage } from "./view";

// Lo que hace el mouse en el editor: elegir y mover, poner una pieza, pintar o borrar paisaje, y trazar caminos y zonas.
// Mientras se arrastra solo cambia lo que dibuja el motor; el atlas cambia una vez, al soltar.

export type EditMode =
  | { kind: "select" }
  | { kind: "piece"; piece: PieceName; size: number }
  /** `radius`, en píxeles de la pantalla. `density`, de 0 a 1. */
  | {
      kind: "brush";
      paint: MixName | { piece: PieceName };
      radius: number;
      density: number;
      size: number;
    }
  | { kind: "eraser"; radius: number }
  | { kind: "road"; line: "caminos" | "calles" | "muros"; size: number }
  | { kind: "zone" };

export type EditTool = AtlasTool & {
  /** Lo que se edita, lo elegido y la herramienta, cada vez que cambian. */
  sync: (atlas: Atlas, items: readonly EditItem[], mode: EditMode) => void;
};

type Hooks = {
  onSelect: (items: EditItem[]) => void;
  onChange: (atlas: Atlas) => void;
  /** Se puso algo nuevo, y queda elegido. Si es un lugar o una zona, falta decir cómo se llama. */
  onPlace: (atlas: Atlas, item: EditItem) => void;
  /** Cómo se llaman un lugar y una zona recién puestos. */
  newName: string;
  newZone: string;
};

/** Las que acepta la base por mapa. */
const MAX_PIECES = 5000;

/** Le cambia los puntos a una línea del motor. */
function bend<T extends { puntos: Point[] }>(lines: T[], index: number, puntos: Point[] | null) {
  const line = lines[index];
  if (line && puntos) lines[index] = { ...line, puntos };
}

const GOLD = "#ffd75e";
const INK = "#1b140c";

export function createEditTool(
  stage: Stage,
  start: Atlas,
  { onSelect, onChange, onPlace, newName, newZone }: Hooks,
): EditTool {
  let atlas = start;
  let items: readonly EditItem[] = [];
  let mode: EditMode = { kind: "select" };
  let mouse: Point | null = null;
  /** Lo que se está arrastrando: `shown` es cómo se ve en este momento. */
  let moving: { shown: Atlas } | null = null;
  /** De dónde se agarró, y cómo queda el atlas al llevarlo `by` (en el mundo). */
  let pulling: { from: Point; change: (by: Point) => Atlas } | null = null;
  let grabbed: { item: EditItem; from: Point } | null = null;
  let box: { from: Point; to: Point } | null = null;

  const scaleOf: ScaleOf = (mapId) => stage.motor.A[mapId]?.s ?? 1;
  const frames: Frames = {
    scaleOf,
    toWorld: (mapId, point) => stage.motor.aMundo(mapId, point),
    toMap: (mapId, point) => stage.motor.aMapa(mapId, point),
  };
  const itemOf = (hit: EngineHit): EditItem => {
    const mapId = hit.m;
    if (hit.k === "lugares") return { mapId, kind: "mark", id: markIdOf(hit.o.id) };
    if (hit.k === "zonas") return { mapId, kind: "mark", id: hit.o.clave };
    if (hit.k === "islas") return { mapId, kind: "mark", id: hit.o.id };
    const list: readonly EngineHit["o"][] = stage.motor.R[mapId]![hit.k];
    return { mapId, kind: hit.k, index: list.indexOf(hit.o) };
  };
  const itemAt = ({ point, world }: Gesture): EditItem | null => {
    const hit = stage.motor.golpe(point[0], point[1], world);
    return hit && itemOf(hit);
  };
  const isSelected = (item: EditItem) => items.some((one) => sameItem(one, item));

  /** Lo elegido, como lo tiene el motor. Un lugar sale una vez por cada mapa donde está. */
  const inMotor = (item: EditItem, motor: Motor): EngineHit[] => {
    if (item.kind === "mark") {
      return Object.entries(motor.R).flatMap(([m, recipe]): EngineHit[] => {
        const place = motor.lugar(m, engineId(item.id));
        if (place) return [{ m, k: "lugares", o: place }];
        const zone = recipe.zonas.find((one) => one.clave === item.id);
        if (zone) return [{ m, k: "zonas", o: zone }];
        const island = recipe.islas.find((one) => one.id === item.id);
        return island ? [{ m, k: "islas", o: island }] : [];
      });
    }
    const o = motor.R[item.mapId]?.[item.kind][item.index];
    return o ? [{ m: item.mapId, k: item.kind, o } as EngineHit] : [];
  };
  const selected = () => items.flatMap((item) => inMotor(item, stage.motor));

  /** Pasa al motor las posiciones de `next`. Solo mira lo que cambió. */
  const preview = (next: Atlas) => {
    const shown = moving?.shown ?? atlas;
    next.maps.forEach((map, at) => {
      const before = shown.maps[at];
      const recipe = stage.motor.R[map.id];
      if (!before || !recipe || before === map) return;
      const put = (o: EnginePiece | EnginePlace | undefined, x: unknown, y: unknown) => {
        if (o && typeof x === "number" && typeof y === "number") Object.assign(o, { x, y });
      };
      map.marks.forEach((mark, i) => {
        if (mark !== before.marks[i])
          put(stage.motor.lugar(map.id, engineId(mark.id)), mark.data.x, mark.data.y);
        // Las líneas se cambian por otras: el motor recuerda cómo dibujó cada una
        if (mark !== before.marks[i] && mark.kind === "zone") {
          const zone = recipe.zonas.findIndex((one) => one.clave === mark.id);
          bend(recipe.zonas, zone, mark.data.puntos as Point[]);
        }
      });
      map.roads.forEach((road, i) => {
        const o = recipe.caminos[i];
        if (o && road !== before.roads[i]) recipe.caminos[i] = { ...o, por: road.via as Point[] };
      });
      if (map.drawing !== before.drawing) {
        const pieces = map.drawing.relieve as EnginePiece[];
        for (const item of items) {
          if (item.mapId !== map.id) continue;
          if (item.kind === "calles") bend(recipe.calles, item.index, pointsOf(next, item));
          if (item.kind === "muros") bend(recipe.muros, item.index, pointsOf(next, item));
          if (item.kind !== "relieve") continue;
          const piece = pieces[item.index];
          put(recipe.relieve[item.index], piece?.x, piece?.y);
        }
      }
    });
    if (moving) moving.shown = next;
    stage.redraw();
  };

  // --- los puntos de una línea elegida
  type Handle = {
    index: number;
    /** Dónde está, en el mundo y en la pantalla. */
    world: Point;
    at: Point;
    /** Entre dos puntos: al tirar de él aparece uno nuevo. */
    added: boolean;
  };
  const line = () => (mode.kind === "select" && items.length === 1 ? items[0]! : null);
  const handles = (): Handle[] => {
    const item = line();
    const points = item && pointsOf(moving?.shown ?? atlas, item);
    if (!item || !points) return [];
    const { motor, toScreen } = stage;
    const isZone = item.kind === "mark";
    const place = (index: number, world: Point, added: boolean): Handle => ({
      index,
      world,
      at: toScreen(world),
      added,
    });
    const own = points.map((point, i) => place(i, motor.aMundo(item.mapId, point), false));
    if (isZone) {
      // Un borde tiene cientos de puntos: se muestran los que entran sin encimarse
      let last: Point | null = null;
      return own.filter(({ at }) => {
        if (last && Math.hypot(at[0] - last[0], at[1] - last[1]) < 26) return false;
        last = at;
        return true;
      });
    }
    // Un camino va de lugar a lugar; una calle o un muro, de su primer punto al último
    const road = item.kind === "caminos" ? motor.R[item.mapId]?.caminos[item.index] : undefined;
    const end = (id: string): Point[] => {
      const found = motor.lugar(item.mapId, id);
      return found ? [motor.aMundo(item.mapId, [found.x, found.y - found.ancho * 0.3])] : [];
    };
    const path = own.map((one) => one.world);
    const whole = road ? [...end(road.de), ...path, ...end(road.a)] : path;
    if (item.kind === "muros" && motor.R[item.mapId]?.muros[item.index]?.cerrado) {
      whole.push(whole[0]!);
    }
    const between = whole.slice(1).flatMap((b, i): Handle[] => {
      const a = whole[i]!;
      const half = place(road ? i : i + 1, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], true);
      const [from, to] = [toScreen(a), toScreen(b)];
      return Math.hypot(from[0] - to[0], from[1] - to[1]) < 44 ? [] : [half];
    });
    return [...between, ...own];
  };
  const handleAt = ([px, py]: Point) =>
    handles().findLast(({ at }) => Math.hypot(at[0] - px, at[1] - py) < 10);
  /** Al tirar de un punto: el borde de una zona se estira; en lo demás se mueve ese punto solo. */
  const pull = (handle: Handle, item: EditItem) => {
    const { index, world, added } = handle;
    const [start, radius] = [atlas, 95 / stage.zoom];
    return (by: Point) => {
      const to: Point = [world[0] + by[0], world[1] + by[1]];
      return item.kind === "mark"
        ? stretchZone(start, item.id, world, by, radius, frames)
        : movePoint(start, item, index, stage.motor.aMapa(item.mapId, to), added);
    };
  };

  // --- trazar un camino, una calle, una muralla o una zona: los puntos marcados hasta ahora, en el mundo
  let draft: { from: Stop | null; start: Point | null; points: Point[] } | null = null;
  let lasso: Point | null = null; // dónde empezó
  /** Un camino va de lugar a lugar; lo demás termina al tocar una de sus puntas. */
  const betweenPlaces = () => mode.kind === "road" && mode.line === "caminos";
  const endsAt = (points: Point[]) => (i: number) =>
    (i === 0 && points.length > 2 && !(mode.kind === "road" && mode.line === "calles")) ||
    (i > 0 && i === points.length - 1 && mode.kind === "road" && !betweenPlaces());
  const isTracing = () => mode.kind === "road" || mode.kind === "zone";
  const dropDraft = () => {
    draft = null;
    lasso = null;
    stage.redraw();
  };
  const trace = (at: Gesture) => {
    if (!betweenPlaces()) {
      const points = draft?.points ?? [];
      const ends = endsAt(points);
      const touched = points.findIndex((point, i) => {
        const [x, y] = stage.toScreen(point);
        return ends(i) && Math.hypot(x - at.point[0], y - at.point[1]) < 12;
      });
      if (touched >= 0) return finish(touched === 0);
      draft ??= { from: null, start: null, points: [] };
      draft.points.push(at.world);
      return stage.redraw();
    }
    const hit = stage.motor.golpe(at.point[0], at.point[1], at.world, {
      solo: ["lugares"],
      margen: 8,
    });
    if (hit?.k !== "lugares") {
      draft?.points.push(at.world);
      return stage.redraw();
    }
    const reached: Stop = { mapId: hit.m, id: markIdOf(hit.o.id) };
    if (!draft?.from) {
      const start = stage.motor.aMundo(hit.m, [hit.o.x, hit.o.y - hit.o.ancho * 0.3]);
      draft = { from: reached, start, points: [] };
      return stage.redraw();
    }
    const placed = addRoad(atlas, draft.from, reached, draft.points, frames);
    if (!placed) return; // el mismo lugar: se sigue
    dropDraft();
    onPlace(placed.atlas, placed.item);
  };
  /** `closed`: vuelve a donde empezó. */
  const finish = (closed: boolean) => {
    const points = draft?.points ?? [];
    dropDraft();
    if (!points[0]) return;
    const mapId = stage.motor.mapaEn(points[0]);
    const placed =
      mode.kind === "zone"
        ? addZone(atlas, mapId, points, newZone, frames)
        : mode.kind === "road" && mode.line !== "caminos"
          ? addLine(atlas, mapId, mode.line, points, closed, mode.size, frames)
          : null;
    if (placed) onPlace(placed.atlas, placed.item);
  };

  // --- pincel y goma: mientras se arrastra se cambia la lista del motor; al soltar, el atlas
  type Line = { points: Point[]; half: number };
  let stroke: {
    last: Point;
    added: Map<string, LoosePiece[]>;
    /** Cómo estaba la lista de cada mapa que se tocó. */
    before: Map<string, EnginePiece[]>;
    lines: Map<string, Line[]>;
  } | null = null;

  /** La lista de dibujos de un mapa, lista para cambiarla sin perder cómo estaba. */
  const touch = (mapId: string) => {
    const recipe = stage.motor.R[mapId]!;
    if (stroke && !stroke.before.has(mapId)) {
      stroke.before.set(mapId, recipe.relieve);
      recipe.relieve = [...recipe.relieve];
    }
    return recipe;
  };
  /** Los caminos y las calles de un mapa, que el pincel esquiva. */
  const linesOf = (mapId: string): Line[] => {
    const known = stroke?.lines.get(mapId);
    if (known) return known;
    const { motor } = stage;
    const recipe = motor.R[mapId]!;
    const lines = [
      ...recipe.caminos.flatMap((road) => {
        const path = motor.camino(mapId, road, motor.a ?? {});
        return path ? [{ points: path.map((p) => motor.aMapa(mapId, p)), half: 5 }] : [];
      }),
      ...recipe.calles.map((street) => ({ points: curva(street.puntos), half: street.ancho / 2 })),
    ];
    stroke?.lines.set(mapId, lines);
    return lines;
  };
  const details = new Map<string, number>();
  const sizeIn = (mapId: string, piece: PieceName) => {
    let detail = details.get(mapId);
    if (detail === undefined) {
      const map = atlas.maps.find((one) => one.id === mapId);
      detail = map ? detailOf(map, scaleOf(mapId)) : 1;
      details.set(mapId, detail);
    }
    return widthOf(piece, detail);
  };

  const spread = (world: Point) => {
    if (mode.kind !== "brush" || !stroke) return;
    const { motor, zoom } = stage;
    const { paint, density, size } = mode;
    const radius = mode.radius / zoom;
    const gap = 1.25 - density * 0.85;
    for (let i = 0; i < 6 + density * 22; i++) {
      const angle = Math.random() * Math.PI * 2;
      const far = radius * Math.sqrt(Math.random());
      const at: Point = [world[0] + Math.cos(angle) * far, world[1] + Math.sin(angle) * far];
      const mapId = motor.mapaEn(at);
      const [x, y] = motor.aMapa(mapId, at);
      if (x < 0 || y < 0 || x > W || y > H) continue;
      const piece = typeof paint === "string" ? pickPiece(paint) : paint.piece;
      const width = sizeIn(mapId, piece) * size * (0.85 + Math.random() * 0.33);
      const recipe = touch(mapId);
      if (recipe.relieve.length >= MAX_PIECES) continue;
      const crowded = recipe.relieve.some((o) => {
        const reach = ((o.ancho + width) / 2) * gap;
        return Math.abs(o.x - x) < reach && Math.abs(o.y - y) < reach * 0.62;
      });
      const onPlaceMark = recipe.lugares.some(
        (o) =>
          Math.abs(o.x - x) < (o.ancho + width) * 0.52 &&
          y > o.y - o.ancho * 0.85 &&
          y < o.y + width * 0.9 + 8,
      );
      if (crowded || onPlaceMark) continue;
      if (linesOf(mapId).some((one) => aTrazo(one.points, x, y) < one.half + width * 0.3)) continue;
      const added = loosePiece(piece, x, y, width);
      recipe.relieve.push({ ...added });
      stroke.added.set(mapId, [...(stroke.added.get(mapId) ?? []), added]);
    }
    stage.redraw();
  };
  const erase = ([px, py]: Point) => {
    if (mode.kind !== "eraser" || !stroke) return;
    const { radius } = mode;
    const gone = new Map<string, Set<EngineHit["o"]>>();
    for (const hit of stage.motor.vistos) {
      if (hit.k !== "relieve" || hit.sx === undefined || hit.sy === undefined) continue;
      const middle = hit.sy - (hit.sh ?? 0) * 0.3;
      const reach = radius + Math.min(hit.sw ?? 0, 40) * 0.2;
      if (Math.hypot(hit.sx - px, middle - py) >= reach) continue;
      gone.set(hit.m, (gone.get(hit.m) ?? new Set()).add(hit.o));
    }
    for (const [mapId, pieces] of gone) {
      const recipe = touch(mapId);
      recipe.relieve = recipe.relieve.filter((o) => !pieces.has(o));
    }
    if (gone.size > 0) stage.redraw();
  };
  const dab = (at: Gesture) => (mode.kind === "brush" ? spread(at.world) : erase(at.point));
  const isPainting = () => mode.kind === "brush" || mode.kind === "eraser";
  const finishStroke = () => {
    const done = stroke;
    stroke = null;
    if (!done) return;
    if (done.added.size > 0) return onChange(addPieces(atlas, done.added));
    // Lo borrado, por su lugar en la lista de antes
    const removed = [...done.before].flatMap(([mapId, before]) => {
      const left = new Set(stage.motor.R[mapId]!.relieve);
      return before.flatMap((o, index): EditItem[] =>
        left.has(o) ? [] : [{ mapId, kind: "relieve", index }],
      );
    });
    if (removed.length > 0) onChange(removeItems(atlas, removed));
  };
  const dropStroke = () => {
    for (const [mapId, before] of stroke?.before ?? []) stage.motor.R[mapId]!.relieve = before;
    stroke = null;
  };

  const put = (at: Gesture) => {
    if (mode.kind !== "piece") return;
    const mapId = stage.motor.mapaEn(at.world);
    const [x, y] = stage.motor.aMapa(mapId, at.world);
    if (x < 0 || y < 0 || x > W || y > H) return;
    const { piece } = mode;
    const width = sizeIn(mapId, piece) * mode.size;
    if (kindOf(piece) === "lugares") {
      const placed = addPlace(atlas, mapId, piece, newName, [x, y], width);
      return onPlace(placed.atlas, placed.item);
    }
    if (stage.motor.R[mapId]!.relieve.length >= MAX_PIECES) return;
    onChange(addPieces(atlas, new Map([[mapId, [loosePiece(piece, x, y, width)]]])));
  };

  const stop = () => {
    moving = null;
    pulling = null;
    grabbed = null;
    box = null;
    stage.redraw();
  };

  return {
    sync(next, chosen, tool) {
      if (next !== atlas) {
        // Se deshizo algo a mitad de un arrastre: lo que se estaba haciendo ya no vale
        stroke = null;
        stop();
        dropDraft();
        details.clear();
      }
      const traced = (one: EditMode) => (one.kind === "road" ? one.line : one.kind);
      if (traced(tool) !== traced(mode)) dropDraft();
      atlas = next;
      items = chosen;
      mode = tool;
      stage.redraw();
    },
    down(at) {
      if (isPainting()) {
        stroke = { last: at.point, added: new Map(), before: new Map(), lines: new Map() };
        dab(at);
        return true;
      }
      if (mode.kind === "zone" && !draft) {
        lasso = at.world;
        return true;
      }
      if (mode.kind !== "select") return false; // al poner piezas, arrastrar mueve el mapa
      if (at.shift) {
        box = { from: at.point, to: at.point };
        return true;
      }
      const handle = handleAt(at.point);
      const own = line();
      if (handle && own) {
        pulling = { from: at.world, change: pull(handle, own) };
        return true;
      }
      const item = itemAt(at);
      // Una pieza suelta se arrastra recién cuando está elegida: el paisaje cubre todo, y si no, no se podría mover el mapa
      const takes =
        item && isLoose(atlas, item) && (item.kind === "mark" || isSelected(item)) ? item : null;
      grabbed = takes && { item: takes, from: at.world };
      return takes !== null;
    },
    drag(at) {
      mouse = at.point;
      if (stroke) {
        const step = mode.kind === "brush" ? mode.radius * 0.35 : 4;
        const { last } = stroke;
        if (Math.hypot(at.point[0] - last[0], at.point[1] - last[1]) > step) {
          stroke.last = at.point;
          dab(at);
        }
        return stage.redraw();
      }
      if (lasso) {
        draft ??= { from: null, start: null, points: [lasso] };
        const last = draft.points.at(-1);
        const { zoom } = stage;
        if (!last || Math.hypot(at.world[0] - last[0], at.world[1] - last[1]) * zoom > 9) {
          draft.points.push(at.world);
        }
        return stage.redraw();
      }
      if (box) {
        box.to = at.point;
        return stage.redraw();
      }
      if (pulling) {
        moving ??= { shown: atlas };
      } else if (!grabbed) {
        return;
      } else if (!moving) {
        if (!isSelected(grabbed.item)) {
          items = [grabbed.item];
          onSelect([grabbed.item]);
        }
        moving = { shown: atlas };
        pulling = { from: grabbed.from, change: (by) => moveItems(atlas, items, by, scaleOf) };
      }
      if (!pulling) return;
      const by: Point = [at.world[0] - pulling.from[0], at.world[1] - pulling.from[1]];
      preview(pulling.change(by));
    },
    drop() {
      if (stroke) return finishStroke();
      if (lasso) return finish(true);
      const area = box;
      const done = moving?.shown;
      stop();
      if (area) {
        const [x0, x1] = [area.from[0], area.to[0]].sort((a, b) => a - b) as Point;
        const [y0, y1] = [area.from[1], area.to[1]].sort((a, b) => a - b) as Point;
        const next = items.filter((item) => isLoose(atlas, item));
        for (const hit of stage.motor.vistos) {
          const { sx, sy } = hit;
          if (hit.k !== "lugares" && hit.k !== "relieve") continue;
          if (sx === undefined || sy === undefined) continue;
          if (sx < x0 || sx > x1 || sy < y0 || sy > y1) continue;
          const item = itemOf(hit);
          if (!next.some((one) => sameItem(one, item))) next.push(item);
        }
        onSelect(next);
      } else if (done) onChange(done);
    },
    cancel() {
      dropStroke();
      if (lasso) dropDraft();
      if (moving) preview(atlas);
      stop();
    },
    tap(at) {
      if (stroke) return finishStroke();
      if (mode.kind === "piece") return put(at);
      lasso = null; // se tocó sin arrastrar: la zona se marca punto por punto
      if (isTracing()) return trace(at);
      stop();
      if (handleAt(at.point)) return;
      const item = itemAt(at);
      if (!at.shift) return onSelect(item ? [item] : []);
      if (!item || !isLoose(atlas, item)) return;
      const others = items.filter((one) => isLoose(atlas, one) && !sameItem(one, item));
      onSelect(isSelected(item) ? others : [...others, item]);
    },
    double(at) {
      if (mode.kind !== "select") return true; // dos piezas seguidas no son un doble clic
      const [handle, item] = [handleAt(at.point), line()];
      if (!handle || !item) return false;
      if (!handle.added) onChange(removePoint(atlas, item, handle.index));
      return true;
    },
    hover(at) {
      if (mode.kind !== "select") {
        mouse = at.point;
        stage.redraw();
        return mode.kind === "piece" ? "copy" : "crosshair";
      }
      if (handleAt(at.point)) return "move";
      const item = itemAt(at);
      if (!item) return "grab";
      if (isLoose(atlas, item) && (item.kind === "mark" || isSelected(item))) return "move";
      return item.kind === "mark" ? "grab" : "pointer";
    },
    leave() {
      mouse = null;
      stage.redraw();
    },
    key(event) {
      if (event.ctrlKey || event.metaKey || event.altKey) return false;
      if (draft && event.key === "Escape") {
        dropDraft();
        return true;
      }
      if (draft && event.key === "Backspace") {
        if (!draft.points.pop()) dropDraft();
        stage.redraw();
        return true;
      }
      if (draft && !betweenPlaces() && event.key === "Enter") {
        finish(false);
        return true;
      }
      const steps: Record<string, Point> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      const step = steps[event.key];
      if (!step || items.length === 0 || !items.every((item) => isLoose(atlas, item))) return false;
      const size = (event.shiftKey ? 10 : 1) / stage.zoom;
      onChange(moveItems(atlas, items, [step[0] * size, step[1] * size], scaleOf));
      return true;
    },
    selected,
    paint(context) {
      const { motor, toScreen, zoom } = stage;
      const outline = () => {
        context.strokeStyle = INK;
        context.lineWidth = 4;
        context.stroke();
        context.strokeStyle = GOLD;
        context.lineWidth = 2;
        context.stroke();
      };
      for (const { m, k, o } of selected()) {
        context.beginPath();
        if (k === "lugares" || k === "relieve") {
          const [x, y] = toScreen(motor.aMundo(m, [o.x, o.y]));
          const width = o.ancho * motor.A[m]!.s * zoom;
          if (width < 2) continue; // ese mapa casi no se ve desde acá
          const [rx, ry] = [Math.max(9, width * 0.6), Math.max(4, width * 0.2)];
          context.ellipse(x, y - 1, rx, ry, 0, 0, 7);
          outline();
        } else if (k === "calles" || k === "muros") {
          for (const [i, point] of o.puntos.entries()) {
            const [x, y] = toScreen(motor.aMundo(m, point));
            if (i === 0) context.moveTo(x, y);
            else context.lineTo(x, y);
          }
          if (k === "muros" && o.cerrado) context.closePath();
          outline();
        }
      }
      for (const { at, added } of handles()) {
        context.beginPath();
        context.arc(at[0], at[1], added ? 4 : 5.5, 0, 7);
        context.fillStyle = added ? "#ffffffb0" : "#ffffff";
        context.fill();
        if (added) continue;
        context.strokeStyle = INK;
        context.lineWidth = 2;
        context.stroke();
      }
      if (draft) {
        const marked = draft.points.map(toScreen);
        const path = [...(draft.start ? [toScreen(draft.start)] : []), ...marked];
        if (mouse && !lasso) path.push(mouse);
        context.beginPath();
        path.forEach((point, i) => (i === 0 ? context.moveTo(...point) : context.lineTo(...point)));
        context.setLineDash([7, 5]);
        outline();
        context.setLineDash([]);
        if (!lasso) {
          const ends = endsAt(marked);
          marked.forEach((point, i) => {
            const closes = ends(i); // tocarlo termina
            context.beginPath();
            context.arc(point[0], point[1], closes ? 7 : 4, 0, 7);
            context.fillStyle = closes ? GOLD : "#ffffff";
            context.fill();
            context.strokeStyle = INK;
            context.lineWidth = 2;
            context.stroke();
          });
        }
      }
      if (mouse && (mode.kind === "brush" || mode.kind === "eraser")) {
        context.beginPath();
        context.arc(mouse[0], mouse[1], mode.radius, 0, 7);
        outline();
      } else if (mouse && mode.kind === "piece") {
        // Cómo va a quedar, antes de ponerla
        const world = stage.toWorld(mouse);
        const mapId = motor.mapaEn(world);
        const image = motor.sprite(mode.piece);
        if (image?.i.lista) {
          const width = sizeIn(mapId, mode.piece) * mode.size * scaleOf(mapId) * zoom;
          const height = (width * image.a.h) / image.a.w;
          context.globalAlpha = 0.65;
          context.drawImage(image.i, mouse[0] - width / 2, mouse[1] - height, width, height);
          context.globalAlpha = 1;
        }
      }
      if (box) {
        const { from, to } = box;
        context.beginPath();
        context.rect(from[0], from[1], to[0] - from[0], to[1] - from[1]);
        context.fillStyle = `${GOLD}26`;
        context.fill();
        outline();
      }
    },
  };
}
