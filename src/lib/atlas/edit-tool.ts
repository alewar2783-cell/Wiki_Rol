import type {
  EngineHit,
  EnginePiece,
  EnginePlace,
  Motor,
  Point,
} from "../../../scripts/mapas/kit/atlas/motor";
import { type EditItem, isLoose, moveItems, sameItem, type ScaleOf } from "./edit";
import { engineId, markIdOf } from "./engine-data";
import type { Atlas } from "./types";
import type { AtlasTool, Gesture, Stage } from "./view";

// Elegir y mover con el mouse. Mientras se arrastra solo cambia lo que dibuja el motor; el atlas cambia una vez, al soltar.

export type EditTool = AtlasTool & {
  /** Lo que se edita y lo elegido, cada vez que cambian. */
  sync: (atlas: Atlas, items: readonly EditItem[]) => void;
};

type Hooks = {
  onSelect: (items: EditItem[]) => void;
  onChange: (atlas: Atlas) => void;
};

const GOLD = "#ffd75e";
const INK = "#1b140c";

export function createEditTool(
  stage: Stage,
  start: Atlas,
  { onSelect, onChange }: Hooks,
): EditTool {
  let atlas = start;
  let items: readonly EditItem[] = [];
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
  const stop = () => {
    moving = null;
    grabbed = null;
    box = null;
    stage.redraw();
  };

  return {
    sync(next, chosen) {
      atlas = next;
      items = chosen;
      stage.redraw();
    },
    down(at) {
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
      if (moving) preview(atlas);
      stop();
    },
    tap(at) {
      stop();
      const item = itemAt(at);
      if (!at.shift) return onSelect(item ? [item] : []);
      if (!item || !isLoose(atlas, item)) return;
      const others = items.filter((one) => isLoose(atlas, one) && !sameItem(one, item));
      onSelect(isSelected(item) ? others : [...others, item]);
    },
    hover(at) {
      const item = itemAt(at);
      if (!item) return "grab";
      if (isLoose(atlas, item) && (item.kind === "mark" || isSelected(item))) return "move";
      return item.kind === "mark" ? "grab" : "pointer";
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
