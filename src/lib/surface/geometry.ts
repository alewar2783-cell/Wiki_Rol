import type { Direction, Point, Rect } from "./types";

export const center = (r: Rect): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** Punto del borde de `rect` en la recta que va de su centro a `toward`. */
export function clipToRect(rect: Rect, toward: Point): Point {
  const c = center(rect);
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (!dx && !dy) return c;
  const t = Math.min(
    dx ? rect.w / 2 / Math.abs(dx) : Infinity,
    dy ? rect.h / 2 / Math.abs(dy) : Infinity,
  );
  return { x: c.x + dx * t, y: c.y + dy * t };
}

export type EdgeShape = {
  /** Recorrido desde el borde de la primera tarjeta hasta el borde de la segunda. */
  points: Point[];
  /** Dónde va el nombre. */
  mid: Point;
};

/** Línea recta (lienzo) o en escuadra (árbol), recortada en el borde de cada tarjeta. */
export function edgeShape(a: Rect, b: Rect, orthogonal = false): EdgeShape {
  const ca = center(a);
  const cb = center(b);
  if (!orthogonal) {
    const p = clipToRect(a, cb);
    const q = clipToRect(b, ca);
    return { points: [p, q], mid: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 } };
  }
  const dx = cb.x - ca.x;
  const dy = cb.y - ca.y;
  // En un árbol manda la altura: solo van de costado las que están casi a la misma altura
  if (Math.abs(dy) - (a.h + b.h) / 2 < 8) {
    const x1 = dx > 0 ? a.x + a.w : a.x;
    const x2 = dx > 0 ? b.x : b.x + b.w;
    const m = (x1 + x2) / 2;
    return {
      points: [
        { x: x1, y: ca.y },
        { x: m, y: ca.y },
        { x: m, y: cb.y },
        { x: x2, y: cb.y },
      ],
      mid: { x: m, y: (ca.y + cb.y) / 2 },
    };
  }
  const y1 = dy > 0 ? a.y + a.h : a.y;
  const y2 = dy > 0 ? b.y : b.y + b.h;
  const m = (y1 + y2) / 2;
  return {
    points: [
      { x: ca.x, y: y1 },
      { x: ca.x, y: m },
      { x: cb.x, y: m },
      { x: cb.x, y: y2 },
    ],
    mid: { x: cb.x, y: (m + y2) / 2 },
  };
}

export const pathData = (points: Point[]) =>
  points.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join("");

/** Triángulo de la punta de flecha en `tip`, apuntando desde `from`. */
export function arrowHead(from: Point, tip: Point, size = 9): string {
  const angle = Math.atan2(tip.y - from.y, tip.x - from.x);
  const corner = (side: number) => ({
    x: tip.x - size * Math.cos(angle + side),
    y: tip.y - size * Math.sin(angle + side),
  });
  return `${pathData([tip, corner(0.45), corner(-0.45)])}Z`;
}

/** Puntas de flecha según la dirección, orientadas con el último tramo que tenga largo. */
export function arrowsFor(points: Point[], direction: Direction): string[] {
  const head = (list: Point[]) => {
    const tip = list[list.length - 1]!;
    const prev = [...list].reverse().find((p) => p.x !== tip.x || p.y !== tip.y);
    return prev ? arrowHead(prev, tip) : "";
  };
  if (direction === "none") return [];
  const heads = [head(points)];
  if (direction === "both") heads.push(head([...points].reverse()));
  return heads.filter(Boolean);
}

export const rectsOverlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
