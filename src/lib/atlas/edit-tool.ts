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

// Lo que hace el mouse en el editor: elegir y mover, poner una pieza, y pintar o borrar paisaje.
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
  | { kind: "eraser"; radius: number };

export type EditTool = AtlasTool & {
  /** Lo que se edita, lo elegido y la herramienta, cada vez que cambian. */
  sync: (atlas: Atlas, items: readonly EditItem[], mode: EditMode) => void;
};

type Hooks = {
  onSelect: (items: EditItem[]) => void;
  onChange: (atlas: Atlas) => void;
  /** Se puso un lugar: falta decir cómo se llama. */
  onPlace: (atlas: Atlas, item: EditItem) => void;
  /** Cómo se llama un lugar recién puesto. */
  newName: string;
};

/** Las que acepta la base por mapa. */
const MAX_PIECES = 5000;

const GOLD = "#ffd75e";
const INK = "#1b140c";

export function createEditTool(
  stage: Stage,
  start: Atlas,
  { onSelect, onChange, onPlace, newName }: Hooks,
): EditTool {
  let atlas = start;
  let items: readonly EditItem[] = [];
  let mode: EditMode = { kind: "select" };
  let mouse: Point | null = null;
  /** Lo que se está arrastrando: `shown` es cómo se ve en este momento. */
  let moving: { from: Point; shown: Atlas } | null = null;
  let grabbed: { item: EditItem; from: Point } | null = null;
  let box: { from: Point; to: Point } | null = null;

  const scaleOf: ScaleOf = (mapId) => stage.motor.A[mapId]?.s ?? 1;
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
      });
      map.roads.forEach((road, i) => {
        const o = recipe.caminos[i];
        if (o && road !== before.roads[i]) o.por = road.via as Point[];
      });
      if (map.drawing !== before.drawing) {
        const pieces = map.drawing.relieve as EnginePiece[];
        for (const item of items) {
          if (item.kind !== "relieve" || item.mapId !== map.id) continue;
          const piece = pieces[item.index];
          put(recipe.relieve[item.index], piece?.x, piece?.y);
        }
      }
    });
    if (moving) moving.shown = next;
    stage.redraw();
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
        details.clear();
      }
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
      if (mode.kind !== "select") return false; // al poner piezas, arrastrar mueve el mapa
      if (at.shift) {
        box = { from: at.point, to: at.point };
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
      if (box) {
        box.to = at.point;
        return stage.redraw();
      }
      if (!grabbed) return;
      if (!moving) {
        if (!isSelected(grabbed.item)) {
          items = [grabbed.item];
          onSelect([grabbed.item]);
        }
        moving = { from: grabbed.from, shown: atlas };
      }
      const by: Point = [at.world[0] - moving.from[0], at.world[1] - moving.from[1]];
      preview(moveItems(atlas, items, by, scaleOf));
    },
    drop() {
      if (stroke) return finishStroke();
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
      if (moving) preview(atlas);
      stop();
    },
    tap(at) {
      if (stroke) return finishStroke();
      if (mode.kind === "piece") return put(at);
      stop();
      const item = itemAt(at);
      if (!at.shift) return onSelect(item ? [item] : []);
      if (!item || !isLoose(atlas, item)) return;
      const others = items.filter((one) => isLoose(atlas, one) && !sameItem(one, item));
      onSelect(isSelected(item) ? others : [...others, item]);
    },
    double: () => mode.kind !== "select", // dos piezas seguidas no son un doble clic
    hover(at) {
      if (mode.kind !== "select") {
        mouse = at.point;
        stage.redraw();
        return mode.kind === "piece" ? "copy" : "crosshair";
      }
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
