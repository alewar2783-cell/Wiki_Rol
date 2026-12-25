import {
  type Camera,
  type EngineHit,
  H,
  Motor,
  type Point,
  W,
} from "../../../scripts/mapas/kit/atlas/motor.js";
import { engineId, toEngineData } from "./engine-data";
import type { Frames } from "./lines";
import { stretch } from "./stretch";
import type { Atlas, AtlasMark } from "./types";

// El atlas en un <canvas>: cámara, gestos y teclado. Dibuja el motor de scripts/mapas, el mismo de la herramienta de
// escritorio. No sabe de React: la pantalla lo crea, le pide que vaya a un lugar y escucha qué se tocó.

export type AtlasPick = { mapId: string; mark: AtlasMark };

/** Un gesto sobre el mapa: dónde, en la pantalla y en el mundo, y si está apretada Mayús. */
export type Gesture = { point: Point; world: Point; shift: boolean };
/** Lo que el visor le presta a una herramienta. */
export type Stage = {
  readonly motor: Motor;
  readonly zoom: number;
  toScreen: (world: Point) => Point;
  toWorld: (screen: Point) => Point;
  redraw: () => void;
};
/** El editor: ve cada gesto antes que la cámara, y dibuja encima del mapa. */
export type AtlasTool = {
  /** Se apretó: ¿se queda con el arrastre? Si no, se mueve el mapa. */
  down: (at: Gesture) => boolean;
  drag: (at: Gesture) => void;
  /** Soltó después de arrastrar. */
  drop: (at: Gesture) => void;
  cancel: () => void;
  /** Tocó sin arrastrar. */
  tap: (at: Gesture) => void;
  /** ¿Usó el doble clic? Si no, el mapa se acerca. */
  double: (at: Gesture) => boolean;
  hover: (at: Gesture) => string;
  leave: () => void;
  /** ¿Usó la tecla? */
  key: (event: KeyboardEvent) => boolean;
  selected: () => EngineHit[];
  paint: (context: CanvasRenderingContext2D) => void;
};

type Options = {
  atlas: Atlas;
  worldSlug: string;
  onPick: (pick: AtlasPick | null) => void;
  /** Los mapas en los que se está, del de arriba al más detallado. */
  onTrail: (mapIds: string[]) => void;
  /** No se pudo bajar un suelo (se reintenta solo). */
  onFail: () => void;
  tool?: (stage: Stage) => AtlasTool;
};

export type AtlasView = {
  goToMap: (mapId: string) => void;
  goToMark: (mapId: string, markId: string) => void;
  zoom: (factor: number) => void;
  home: () => void;
  /** Cuánto mide en el mundo una unidad de ese mapa. */
  scaleOf: (mapId: string) => number;
  frames: () => Frames;
  /** Un paso corto en la pantalla, en unidades del mundo: dónde cae una copia. */
  offset: () => Point;
  /** Los mismos mapas con otros datos (algo se descubrió): sigue donde estaba, sin volver a bajar las imágenes. */
  update: (atlas: Atlas) => void;
  destroy: () => void;
};

const FLY_MS = 800;
const TAP_PX = 5;
/** Cuánto después del último movimiento se da por terminado un acercamiento. */
const REST_MS = 150;
/** Zoom del mapa de arriba con el que ya se ve entero el de adentro (un poco más que el `DESDE` del motor). */
const INSIDE = 1.5;
/** El color del mar, el mismo del motor. */
const SEA = "#3a5058";

class WikiMotor extends Motor {
  constructor(
    atlas: Atlas,
    private readonly worldSlug: string,
  ) {
    super(toEngineData(atlas));
    this.grounds = new Map(atlas.maps.map((map) => [map.id, map.ground]));
    this.islands = new Map(
      atlas.maps.flatMap((map) =>
        map.marks.flatMap((mark): [string, string][] =>
          mark.asset ? [[mark.id, mark.asset]] : [],
        ),
      ),
    );
  }
  private readonly grounds: Map<string, string>;
  private readonly islands: Map<string, string>;
  urlPieza(file: string) {
    return `/piezas-mapa/${file}`;
  }
  urlSuelo(map: string) {
    return `/w/${this.worldSlug}/mapa/${this.grounds.get(map)}`;
  }
  urlIsla(_map: string, island: string) {
    return `/w/${this.worldSlug}/mapa/${this.islands.get(island)}`;
  }
}

/** ¿Los mapas encajan igual y ninguna zona cambió? Entonces los bordes de cada suelo siguen sirviendo. */
function sameFrame(a: Atlas, b: Atlas): boolean {
  const zones = (atlas: Atlas) =>
    atlas.maps.flatMap((map) => [
      map.id,
      map.parent,
      ...map.marks.filter((mark) => mark.kind === "zone").map((mark) => mark.data),
    ]);
  const [before, after] = [zones(a), zones(b)];
  return before.length === after.length && before.every((one, i) => one === after[i]);
}

export function createAtlasView(canvas: HTMLCanvasElement, options: Options): AtlasView {
  const { worldSlug, onPick, onTrail, onFail } = options;
  let atlas = options.atlas;
  let motor = new WikiMotor(atlas, worldSlug);
  const context = canvas.getContext("2d")!; // «2d» existe en todos los navegadores que abren la wiki
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  let marks = new Map<string, AtlasMark>();

  const camera: Camera = { x: W / 2, y: H / 2, k: 0.5 };
  let width = 0;
  let height = 0;
  let ratio = 1;
  let frame = 0;
  let flight: { from: Camera; to: Camera; start: number } | null = null;
  let trail = "";
  let started = false;
  let gone = false;
  // Mientras se pellizca se estira el último dibujo completo: en un celular lento, dibujar todo en cada cuadro se traba
  let painted: Camera | null = null; // la cámara con la que se dibujó lo que se ve
  let photo: { of: Camera; image: HTMLCanvasElement } | null = null;
  let resting: ReturnType<typeof setTimeout> | undefined;

  let maxZoom = 1;
  const minZoom = () => Math.min(width / W, height / H) * 0.8;
  const clampZoom = (k: number) => Math.max(minZoom(), Math.min(maxZoom, k));
  const toWorld = (px: number, py: number): Point => [
    camera.x + (px - width / 2) / camera.k,
    camera.y + (py - height / 2) / camera.k,
  ];
  const toScreen = ([x, y]: Point): Point => [
    (x - camera.x) * camera.k + width / 2,
    (y - camera.y) * camera.k + height / 2,
  ];
  const redraw = () => {
    if (!frame && !gone) frame = requestAnimationFrame(draw);
  };
  /** Se está acercando o alejando: los detalles esperan a que se quede quieto. */
  const zooming = () => {
    clearTimeout(resting);
    resting = setTimeout(settle, REST_MS);
  };
  const settle = () => {
    clearTimeout(resting);
    resting = undefined;
    photo = null;
    redraw();
  };
  /** Estira el último dibujo hasta la cámara de ahora. Falso si ya no alcanza. */
  const drawPhoto = (): boolean => {
    if (!photo) {
      if (!painted) return false;
      const image = document.createElement("canvas");
      image.width = canvas.width;
      image.height = canvas.height;
      image.getContext("2d")!.drawImage(canvas, 0, 0);
      photo = { of: painted, image };
    }
    const to = stretch(photo.of, camera, width, height);
    if (!to) return false;
    painted = null; // lo que se ve ya no es un dibujo completo
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.globalAlpha = 1;
    // En lo que la foto no tapa, el suelo de afuera
    context.fillStyle = SEA;
    context.fillRect(0, 0, width, height);
    const ground = motor.suelos[`${motor.raiz}:1`]?.b;
    const [x, y] = toScreen([0, 0]);
    if (ground) context.drawImage(ground, x, y, W * camera.k, H * camera.k);
    context.drawImage(photo.image, to.x, to.y, to.width, to.height);
    return true;
  };
  const tool = options.tool?.({
    get motor() {
      return motor;
    },
    get zoom() {
      return camera.k;
    },
    toScreen,
    toWorld: ([px, py]) => toWorld(px, py),
    redraw,
  });

  function draw(now: number) {
    frame = 0;
    if (!width || !height) return;
    if (flight) {
      const t = Math.min(1, Math.max(0, (now - flight.start) / FLY_MS));
      const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      const { from, to } = flight;
      camera.k = Math.exp(Math.log(from.k) * (1 - eased) + Math.log(to.k) * eased);
      // Al acercarse, primero se llega y después se agranda; al alejarse, al revés
      const move = to.k > from.k ? 1 - (1 - eased) ** 1.8 : eased ** 1.8;
      camera.x = from.x + (to.x - from.x) * move;
      camera.y = from.y + (to.y - from.y) * move;
      if (t >= 1) flight = null;
      else redraw();
    }
    // Que el mapa no se pierda de vista
    camera.x = Math.max(0, Math.min(W, camera.x));
    camera.y = Math.max(0, Math.min(H, camera.y));
    if (pinch && resting && drawPhoto()) return;
    photo = null;
    painted = { ...camera };
    motor.pinta(context, width, height, camera, {
      jugador: !atlas.gm,
      dpr: ratio,
      sel: tool?.selected() ?? null,
      apuro: resting !== undefined || flight !== null,
    });
    if (tool) {
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      tool.paint(context);
    }

    const ids: string[] = [];
    let at: string | undefined = motor.mapaEn([camera.x, camera.y]);
    for (; at; at = motor.arbol[at]?.en) ids.unshift(at);
    if (ids.join() !== trail) {
      trail = ids.join();
      onTrail(ids);
    }
  }

  const fly = (to: Camera) => {
    const target = { ...to, k: clampZoom(to.k) };
    if (calm.matches || !started) Object.assign(camera, target);
    else flight = { from: { ...camera }, to: target, start: performance.now() };
    redraw();
  };
  // En una pantalla angosta, encuadrar un mapa entero no alcanza para entrar en él: nunca menos que este zoom
  const entry = (mapId: string) => {
    const outer = motor.arbol[mapId]?.en;
    return outer ? INSIDE / motor.A[outer]!.s : 0;
  };
  const viewOf = (mapId: string): Camera => {
    let box = motor.marco(mapId);
    const land = mapId === motor.raiz ? motor.R[mapId]!.zonas.flatMap((zone) => zone.puntos) : [];
    if (land.length > 0) {
      const xs = land.map((p) => p[0]);
      const ys = land.map((p) => p[1]);
      const x = Math.min(...xs) - 40;
      const y = Math.min(...ys) - 40;
      box = { x, y, w: Math.max(...xs) + 40 - x, h: Math.max(...ys) + 40 - y };
    }
    return {
      x: box.x + box.w / 2,
      y: box.y + box.h / 2,
      k: Math.max(entry(mapId), Math.min(width / box.w, height / box.h)),
    };
  };
  const zoomAt = (factor: number, px: number, py: number) => {
    flight = null;
    const before = toWorld(px, py);
    camera.k = clampZoom(camera.k * factor);
    const after = toWorld(px, py);
    camera.x += before[0] - after[0];
    camera.y += before[1] - after[1];
    zooming();
    redraw();
  };

  // --- gestos
  const fingers = new Map<number, Point>();
  let drag: { px: number; py: number; x: number; y: number; moved: boolean } | null = null;
  let space = false; // con la barra apretada se mueve el mapa, esté la herramienta que esté
  let held = false; // la herramienta se quedó con este arrastre
  let pinch: { distance: number; k: number } | null = null;
  let box = canvas.getBoundingClientRect();
  const local = (event: PointerEvent | WheelEvent | MouseEvent): Point => [
    event.clientX - box.left,
    event.clientY - box.top,
  ];
  const twoFingers = () => {
    const [a, b] = [...fingers.values()] as [Point, Point]; // solo se llama con dos dedos
    return {
      distance: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])),
      x: (a[0] + b[0]) / 2,
      y: (a[1] + b[1]) / 2,
    };
  };
  const startDrag = ([px, py]: Point, moved: boolean) => {
    drag = { px, py, x: camera.x, y: camera.y, moved };
  };
  const gesture = (event: MouseEvent): Gesture => {
    const point = local(event);
    return { point, world: toWorld(...point), shift: event.shiftKey };
  };
  const hit = (point: Point): EngineHit | null =>
    motor.golpe(point[0], point[1], toWorld(...point), { solo: ["lugares", "islas", "zonas"] });

  const down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    box = canvas.getBoundingClientRect();
    flight = null;
    const point = local(event);
    fingers.set(event.pointerId, point);
    if (fingers.size === 2) {
      if (held) tool?.cancel();
      held = false;
      pinch = { distance: twoFingers().distance, k: camera.k };
      drag = null;
    } else if (fingers.size === 1) {
      startDrag(point, false);
      held = (!space && tool?.down(gesture(event))) || false;
    }
  };
  const move = (event: PointerEvent) => {
    const point = local(event);
    if (!fingers.has(event.pointerId)) {
      if (event.pointerType === "mouse") {
        canvas.style.cursor =
          (!space && tool?.hover(gesture(event))) ||
          (hit(point)?.k === "lugares" ? "pointer" : "grab");
      }
      return;
    }
    if (pinch && fingers.size === 2) {
      const before = twoFingers();
      const anchor = toWorld(before.x, before.y);
      fingers.set(event.pointerId, point);
      const now = twoFingers();
      camera.k = clampZoom((pinch.k * now.distance) / pinch.distance);
      const moved = toWorld(now.x, now.y);
      camera.x += anchor[0] - moved[0];
      camera.y += anchor[1] - moved[1];
      zooming();
      redraw();
      return;
    }
    fingers.set(event.pointerId, point);
    if (!drag) return;
    if (!drag.moved && Math.hypot(point[0] - drag.px, point[1] - drag.py) < TAP_PX) return;
    drag.moved = true;
    if (held) return tool?.drag(gesture(event));
    canvas.style.cursor = "grabbing";
    camera.x = drag.x - (point[0] - drag.px) / camera.k;
    camera.y = drag.y - (point[1] - drag.py) / camera.k;
    redraw();
  };
  const up = (event: PointerEvent) => {
    if (!fingers.delete(event.pointerId)) return;
    if (held && drag?.moved) {
      if (event.type === "pointerup") tool?.drop(gesture(event));
      else tool?.cancel();
    }
    held = false;
    const tapped = event.type === "pointerup" && drag !== null && !drag.moved && !pinch;
    drag = null;
    if (pinch) settle(); // se levantó un dedo: el dibujo completo, ya
    const [left] = fingers.values();
    if (fingers.size === 1 && left) {
      pinch = null;
      startDrag(left, true); // queda un dedo: sigue arrastrando sin saltar
      return;
    }
    if (fingers.size === 0) pinch = null;
    if (!tapped) return;
    if (tool) return space ? undefined : tool.tap(gesture(event));
    const found = hit(local(event));
    const key =
      found?.k === "zonas"
        ? found.o.clave
        : found?.k === "lugares" || found?.k === "islas"
          ? found.o.id
          : "";
    const mark = marks.get(key);
    onPick(found && mark ? { mapId: found.m, mark } : null);
  };
  const wheel = (event: WheelEvent) => {
    event.preventDefault();
    box = canvas.getBoundingClientRect();
    const delta = Math.max(-240, Math.min(240, event.deltaMode ? event.deltaY * 32 : event.deltaY));
    zoomAt(Math.exp(-delta * (event.ctrlKey ? 0.01 : 0.0021)), ...local(event));
  };
  const doubleClick = (event: MouseEvent) => {
    if (tool?.double(gesture(event))) return;
    if (hit(local(event))?.k !== "lugares") zoomAt(1.9, ...local(event));
  };
  const leave = () => tool?.leave();
  const release = (event: KeyboardEvent) => {
    if (event.key === " ") space = false;
  };
  const key = (event: KeyboardEvent) => {
    if (tool && event.key === " ") {
      space = true;
      return event.preventDefault();
    }
    if (tool?.key(event)) return event.preventDefault();
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = 80 / camera.k;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => (camera.x -= step),
      ArrowRight: () => (camera.x += step),
      ArrowUp: () => (camera.y -= step),
      ArrowDown: () => (camera.y += step),
      "+": () => zoomAt(1.4, width / 2, height / 2),
      "=": () => zoomAt(1.4, width / 2, height / 2),
      "-": () => zoomAt(1 / 1.4, width / 2, height / 2),
      "0": () => fly(viewOf(motor.raiz)),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    flight = null;
    action();
    redraw();
  };

  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", wheel, { passive: false });
  canvas.addEventListener("dblclick", doubleClick);
  canvas.addEventListener("keydown", key);
  canvas.addEventListener("pointerleave", leave);
  window.addEventListener("keyup", release);

  const adopt = (next: Atlas) => {
    atlas = next;
    marks = new Map(
      atlas.maps.flatMap((map) =>
        map.marks.map((mark): [string, AtlasMark] => [
          mark.kind === "place" ? engineId(mark.id) : mark.id,
          mark,
        ]),
      ),
    );
    motor.fijo = !tool;
    painted = null; // lo que se ve es de antes: no sirve para estirar
    photo = null;
    maxZoom = 3 / Math.min(...Object.values(motor.A).map((place) => place.s));
    // Un celular no aguanta varios suelos de 4 000 px a la vez
    if (window.matchMedia("(pointer: coarse)").matches) motor.tope = 1;
    motor.alCargar = redraw;
    motor.falla = () => {
      if (!gone) onFail();
    };
  };
  adopt(atlas);
  const observer = new ResizeObserver(() => {
    box = canvas.getBoundingClientRect();
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    painted = null;
    photo = null;
    if (!started && width && height) {
      fly(viewOf(atlas.focus)); // la primera vez, sin viaje
      started = true;
    }
    redraw();
  });
  observer.observe(canvas);

  return {
    goToMap: (mapId) => {
      if (motor.R[mapId]) fly(viewOf(mapId));
    },
    goToMark: (mapId, markId) => {
      const recipe = motor.R[mapId];
      if (!recipe) return;
      let map = mapId;
      let place = motor.lugar(map, engineId(markId));
      if (!place) {
        const inside = motor.hijos[map]?.find((one) => motor.arbol[one]?.zona === markId);
        if (inside) return fly(viewOf(inside)); // el reino tiene mapa propio: se entra
        const zone = recipe.zonas.find((one) => one.clave === markId);
        const points = zone?.puntos ?? recipe.islas.find((one) => one.id === markId)?.costa.flat();
        if (!points?.length) return;
        const xs = points.map((p) => p[0]);
        const ys = points.map((p) => p[1]);
        const [x0, y0] = motor.aMundo(map, [Math.min(...xs), Math.min(...ys)]);
        const [x1, y1] = motor.aMundo(map, [Math.max(...xs), Math.max(...ys)]);
        const k = Math.min(width / (x1 - x0), height / (y1 - y0)) * 0.9;
        fly({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, k });
        return;
      }
      // El mismo lugar, en el mapa más detallado que lo tenga
      for (;;) {
        const inner = motor.dueno(map, place.x, place.y);
        const same: typeof place | undefined = inner ? motor.lugar(inner, place.id) : undefined;
        if (!inner || !same) break;
        map = inner;
        place = same;
      }
      const own = motor.hijos[map]?.find((one) => motor.arbol[one]?.lugar === place.id);
      if (own) return fly(viewOf(own)); // tiene mapa propio: se entra
      const [x, y] = motor.aMundo(map, [place.x, place.y]);
      fly({ x, y, k: Math.max(0.9, entry(map), width / (850 * motor.A[map]!.s)) });
    },
    zoom: (factor) => zoomAt(factor, width / 2, height / 2),
    home: () => fly(viewOf(motor.raiz)),
    scaleOf: (mapId) => motor.A[mapId]?.s ?? 1,
    frames: () => ({
      scaleOf: (mapId) => motor.A[mapId]?.s ?? 1,
      toWorld: (mapId, point) => motor.aMundo(mapId, point),
      toMap: (mapId, world) => motor.aMapa(mapId, world),
    }),
    offset: () => [26 / camera.k, 26 / camera.k],
    update: (next) => {
      if (next === atlas) return;
      const before = motor;
      const still = sameFrame(atlas, next);
      motor = new WikiMotor(next, worldSlug);
      motor.hereda(before);
      if (still) motor.vers = before.vers; // rehacer los bordes de cada suelo es lo más caro
      adopt(next);
      redraw();
    },
    destroy: () => {
      gone = true;
      cancelAnimationFrame(frame);
      clearTimeout(resting);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("wheel", wheel);
      canvas.removeEventListener("dblclick", doubleClick);
      canvas.removeEventListener("keydown", key);
      canvas.removeEventListener("pointerleave", leave);
      window.removeEventListener("keyup", release);
      for (const map of atlas.maps) motor.tira(map.id); // suelta las imágenes grandes
    },
  };
}
