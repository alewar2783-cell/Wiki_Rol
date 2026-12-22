import type { Point, Rect, Size } from "./types";

/** Encuadre: un punto del mundo `p` se ve en `p * z + (x, y)`, en píxeles del contenedor. */
export type View = { x: number; y: number; z: number };

export const MIN_ZOOM = 0.15;
export const MAX_ZOOM = 3;

export const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

export const screenToWorld = (view: View, p: Point): Point => ({
  x: (p.x - view.x) / view.z,
  y: (p.y - view.y) / view.z,
});

/** Dónde queda algo de tamaño `size` soltado en `at`: centrado en el cursor, con cualquier zoom y desplazamiento. */
export function dropPoint(view: View, at: Point, size: Size): Point {
  const world = screenToWorld(view, at);
  return { x: Math.round(world.x - size.w / 2), y: Math.round(world.y - size.h / 2) };
}

export const panBy = (view: View, dx: number, dy: number): View => ({
  x: view.x + dx,
  y: view.y + dy,
  z: view.z,
});

/** Zoom dejando quieto lo que está debajo de `at` (el cursor o el centro). */
export function zoomAt(view: View, at: Point, factor: number): View {
  const z = clampZoom(view.z * factor);
  const k = z / view.z;
  return { x: at.x - (at.x - view.x) * k, y: at.y - (at.y - view.y) * k, z };
}

/** Factor de zoom de un evento de rueda. Con Ctrl (pellizco del panel táctil) los valores son chicos. */
export function wheelFactor(deltaY: number, deltaMode: number, ctrlKey: boolean): number {
  const px = deltaY * (deltaMode === 1 ? 16 : deltaMode === 2 ? 400 : 1);
  const clamped = Math.max(-200, Math.min(200, px));
  return Math.exp(-clamped * (ctrlKey ? 0.01 : 0.0016));
}

/** Pellizco: se calcula siempre desde el inicio del gesto, así no acumula error. */
export function pinchView(start: View, from: [Point, Point], to: [Point, Point]): View {
  const dist = ([a, b]: [Point, Point]) => Math.hypot(a.x - b.x, a.y - b.y) || 1;
  const mid = ([a, b]: [Point, Point]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const world = screenToWorld(start, mid(from));
  const z = clampZoom((start.z * dist(to)) / dist(from));
  const m = mid(to);
  return { x: m.x - world.x * z, y: m.y - world.y * z, z };
}

export function boundsOf(rects: Rect[]): Rect | null {
  if (rects.length === 0) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const r of rects) {
    x0 = Math.min(x0, r.x);
    y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + r.w);
    y1 = Math.max(y1, r.y + r.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** «Ver todo»: centra el contenido dejando margen y abajo el lugar de las herramientas. */
export function fitView(
  rects: Rect[],
  size: Size,
  { padding = 24, bottom = 56, maxZoom = 1.15 } = {},
): View {
  const b = boundsOf(rects);
  const width = Math.max(1, size.w - 2 * padding);
  const height = Math.max(1, size.h - padding - bottom);
  if (!b) return { x: size.w / 2, y: size.h / 2, z: 1 };
  const z = clampZoom(Math.min(width / (b.w || 1), height / (b.h || 1), maxZoom));
  return {
    x: (size.w - b.w * z) / 2 - b.x * z,
    y: padding + (height - b.h * z) / 2 - b.y * z,
    z,
  };
}

/** Corre el encuadre lo justo para que se vea `rect` (foco con teclado). */
export function revealRect(view: View, rect: Rect, size: Size, margin = 12): View {
  const shift = (start: number, length: number, total: number) => {
    if (start < margin || length > total - 2 * margin) return margin - start;
    const over = start + length - (total - margin);
    return over > 0 ? -over : 0;
  };
  const dx = shift(rect.x * view.z + view.x, rect.w * view.z, size.w);
  const dy = shift(rect.y * view.z + view.y, rect.h * view.z, size.h);
  return dx || dy ? panBy(view, dx, dy) : view;
}
