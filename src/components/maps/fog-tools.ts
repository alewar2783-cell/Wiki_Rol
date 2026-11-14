import {
  applyCircle,
  applyEllipse,
  applyRect,
  cloneMask,
  type FogGrid,
  type FogMask,
} from "@/lib/fog/mask";

// F9b (niebla de guerra): las herramientas del GM como funciones puras (sin React ni Leaflet, para
// probarlas en Vitest). Un «gesto» es un trazo o una forma que dura de que se pulsa a que se suelta; todo
// va en píxeles del mapa.

/** Cuánto se espera, desde el último trazo, antes de guardar la niebla (así se juntan varios trazos). */
export const SAVE_DELAY_MS = 400;

export type FogTool =
  "brush-reveal" | "brush-hide" | "rect-reveal" | "rect-hide" | "ellipse-reveal" | "ellipse-hide";

export const FOG_TOOLS: readonly FogTool[] = [
  "brush-reveal",
  "rect-reveal",
  "ellipse-reveal",
  "brush-hide",
  "rect-hide",
  "ellipse-hide",
];

export type FogShape = "brush" | "rect" | "ellipse";

export const toolReveals = (tool: FogTool): boolean => tool.endsWith("-reveal");

export function toolShape(tool: FogTool): FogShape {
  if (tool.startsWith("rect")) return "rect";
  if (tool.startsWith("ellipse")) return "ellipse";
  return "brush";
}

export type FogPoint = { x: number; y: number };

/**
 * Un gesto en marcha. `size` es el radio del pincel (píxeles del mapa). `start` es donde se pulsó y `end`
 * el último punto; `from` es el punto anterior a `end` (el pincel pinta el tramo `from → end`, y así
 * cada tramo se puede aplicar a medida que llega, sin recorrer todo el trazo de nuevo).
 */
export type FogGesture = {
  tool: FogTool;
  size: number;
  start: FogPoint;
  from: FogPoint;
  end: FogPoint;
};

/** Lo que el mapa llama cuando el puntero pinta (puntos en píxeles del mapa). */
export type FogPaintHandlers = {
  onStart: (point: FogPoint) => void;
  onMove: (point: FogPoint) => void;
  /** Soltó el puntero (con su último punto, si lo hay). */
  onEnd: (point?: FogPoint) => void;
};

export function beginGesture(tool: FogTool, point: FogPoint, brushSize: number): FogGesture {
  return { tool, size: brushSize, start: point, from: point, end: point };
}

export function extendGesture(gesture: FogGesture, point: FogPoint): FogGesture {
  return { ...gesture, from: gesture.end, end: point };
}

const finitePoint = (point: FogPoint): boolean =>
  Number.isFinite(point.x) && Number.isFinite(point.y);

/** Tope de círculos por tramo: un salto enorme no puede colgar el navegador. */
const MAX_STEPS_PER_SEGMENT = 2000;

/**
 * Aplica el gesto a `mask` (la muta). El pincel pinta un círculo de radio `brushSize` en `end` y une
 * `from → end` con círculos separados a lo sumo medio radio: un trazo rápido no deja huecos. El
 * rectángulo y la elipse usan la caja entre `start` y `end` (en cualquier orden de esquinas). Con
 * coordenadas no finitas no cambia nada (un `from` inválido se ignora y solo se pinta `end`).
 */
export function applyGesture(mask: FogMask, gesture: FogGesture, brushSize: number): void {
  const { tool, start, from, end } = gesture;
  const reveal = toolReveals(tool);
  const shape = toolShape(tool);
  if (shape === "rect") {
    applyRect(mask, start.x, start.y, end.x, end.y, reveal);
    return;
  }
  if (shape === "ellipse") {
    applyEllipse(mask, start.x, start.y, end.x, end.y, reveal);
    return;
  }
  if (!finitePoint(end) || !Number.isFinite(brushSize) || brushSize <= 0) return;
  if (!finitePoint(from)) {
    applyCircle(mask, end.x, end.y, brushSize, reveal);
    return;
  }
  const distance = Math.hypot(end.x - from.x, end.y - from.y);
  const steps = Math.min(MAX_STEPS_PER_SEGMENT, Math.max(1, Math.ceil(distance / (brushSize / 2))));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    applyCircle(
      mask,
      from.x + (end.x - from.x) * t,
      from.y + (end.y - from.y) * t,
      brushSize,
      reveal,
    );
  }
}

/**
 * Copia de `base` con el gesto aplicado: la vista previa de un rectángulo o una elipse mientras se
 * arrastra. No muta `base`. (Con el pincel solo refleja el último tramo.)
 */
export function previewMask(base: FogMask, gesture: FogGesture): FogMask {
  const copy = cloneMask(base);
  applyGesture(copy, gesture, gesture.size);
  return copy;
}

// ---------------------------------------------------------------------------------------------
// Tamaño del pincel
// ---------------------------------------------------------------------------------------------

export type BrushBounds = { min: number; max: number; default: number };

const saneCell = (cell: number): number => (Number.isFinite(cell) && cell > 0 ? cell : 1);

/**
 * Radios posibles del pincel, en píxeles del mapa: el mínimo es una celda (siempre ≥ media celda: con
 * menos, el centro de ninguna celda cae dentro y el pincel no haría nada), el máximo un quinto del lado
 * mayor del mapa y el valor por defecto un 3 % de ese lado.
 */
export function brushSizeBounds(grid: FogGrid): BrushBounds {
  const cell = saneCell(grid.cell);
  const longest = Math.max(1, grid.cols, grid.rows) * cell;
  const min = cell;
  const max = Math.max(min, Math.round(longest / 5));
  const preferred = Math.round(longest * 0.03);
  return { min, max, default: Math.min(max, Math.max(min, preferred)) };
}

/** El tamaño dentro del rango; un valor que no es un número vuelve al valor por defecto. */
export function clampBrushSize(size: number, bounds: BrushBounds): number {
  if (!Number.isFinite(size)) return bounds.default;
  return Math.min(bounds.max, Math.max(bounds.min, size));
}

// ---------------------------------------------------------------------------------------------
// Sincronía con el servidor
// ---------------------------------------------------------------------------------------------

/**
 * ¿La niebla que llegó del servidor (`incoming`, base64) reemplaza la máscara de trabajo del GM?
 * - Nunca mientras haya cambios sin guardar (`dirty`): el aviso de un guardado propio refresca la
 *   niebla, y esa lectura no puede borrar lo pintado entre tanto.
 * - No si es la misma que ya se tiene (`current`): es el eco del propio guardado, sin nada que redibujar.
 * - No si es un guardado propio anterior (`saved`): una lectura atrasada que llega tarde.
 * - En cualquier otro caso (primera carga, otra pestaña, otro dispositivo) sí.
 */
export function shouldAdoptServerMask(input: {
  incoming: string;
  current: string | null;
  dirty: boolean;
  saved: readonly string[];
}): boolean {
  if (input.dirty) return false;
  if (input.incoming === input.current) return false;
  return !input.saved.includes(input.incoming);
}
