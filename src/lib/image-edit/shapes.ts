import { MAX_PENCIL_NUMBERS, type Shape } from "./schema";

// F9a: geometría pura de las anotaciones. No importa Konva: `shapeNode` devuelve un descriptor
// `{ component, props }` que usan tanto el escenario en pantalla como el de exportación, así lo que se ve
// es lo que se exporta. Todas las medidas están en píxeles de la IMAGEN (el zoom escala el trazo).

export type ShapeNode = {
  component: "Line" | "Arrow" | "Rect" | "Ellipse" | "Text";
  props: Record<string, unknown>;
};

/** Descriptor Konva de una forma. */
export function shapeNode(shape: Shape): ShapeNode {
  switch (shape.type) {
    case "pencil":
      return {
        component: "Line",
        props: {
          id: shape.id,
          points: [...shape.points],
          stroke: shape.color,
          strokeWidth: shape.strokeWidth,
          tension: 0.4,
          lineCap: "round",
          lineJoin: "round",
        },
      };
    case "line":
      return {
        component: "Line",
        props: {
          id: shape.id,
          points: [...shape.points],
          stroke: shape.color,
          strokeWidth: shape.strokeWidth,
          lineCap: "round",
          lineJoin: "round",
        },
      };
    case "arrow":
      return {
        component: "Arrow",
        props: {
          id: shape.id,
          points: [...shape.points],
          stroke: shape.color,
          fill: shape.color,
          strokeWidth: shape.strokeWidth,
          pointerLength: Math.max(10, shape.strokeWidth * 3),
          pointerWidth: Math.max(10, shape.strokeWidth * 3),
          lineCap: "round",
          lineJoin: "round",
        },
      };
    case "rect": {
      // Tras recortar a la imagen, el ancho/alto puede quedar negativo: se normaliza a un Rect válido.
      const { x, y, width, height } = normalRect(shape);
      return {
        component: "Rect",
        props: {
          id: shape.id,
          x,
          y,
          width,
          height,
          stroke: shape.color,
          strokeWidth: shape.strokeWidth,
        },
      };
    }
    case "ellipse":
      return {
        component: "Ellipse",
        props: {
          id: shape.id,
          x: shape.x,
          y: shape.y,
          radiusX: shape.radiusX,
          radiusY: shape.radiusY,
          stroke: shape.color,
          strokeWidth: shape.strokeWidth,
        },
      };
    case "text":
      return {
        component: "Text",
        props: {
          id: shape.id,
          x: shape.x,
          y: shape.y,
          text: shape.text,
          fontSize: shape.fontSize,
          fill: shape.color,
        },
      };
  }
}

/** Rectángulo con x/y en la esquina menor y ancho/alto positivos. */
function normalRect(r: { x: number; y: number; width: number; height: number }) {
  return {
    x: Math.min(r.x, r.x + r.width),
    y: Math.min(r.y, r.y + r.height),
    width: Math.abs(r.width),
    height: Math.abs(r.height),
  };
}

/** Distancia de (px,py) al segmento (x1,y1)-(x2,y2). */
function distToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/**
 * Ramer–Douglas–Peucker sobre pares x,y consecutivos: quita los puntos que se desvían menos que
 * `tolerance` de la recta que une a sus vecinos conservados. Siempre conserva el primero y el último.
 * Iterativo (sin recursión) porque un trazo puede tener miles de puntos.
 */
export function simplifyPoints(points: number[], tolerance: number): number[] {
  const n = Math.floor(points.length / 2);
  if (n <= 2) return [...points];
  // `?? 0` solo satisface al compilador (noUncheckedIndexedAccess): los índices siempre existen.
  const at = (i: number) => points[i] ?? 0;
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const stack: Array<[number, number]> = [[0, n - 1]];
  while (stack.length > 0) {
    const [a, b] = stack.pop() as [number, number];
    let maxDist = -1;
    let index = -1;
    for (let i = a + 1; i < b; i++) {
      const d = distToSegment(
        at(2 * i),
        at(2 * i + 1),
        at(2 * a),
        at(2 * a + 1),
        at(2 * b),
        at(2 * b + 1),
      );
      if (d > maxDist) {
        maxDist = d;
        index = i;
      }
    }
    if (index !== -1 && maxDist > tolerance) {
      keep[index] = 1;
      stack.push([a, index], [index, b]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(at(2 * i), at(2 * i + 1));
  return out;
}

/** Sube la tolerancia hasta que el trazo entra en `MAX_PENCIL_NUMBERS` números. */
export function fitPencil(points: number[]): number[] {
  if (points.length <= MAX_PENCIL_NUMBERS) return [...points];
  let tolerance = 0.5;
  for (let i = 0; i < 30; i++) {
    const out = simplifyPoints(points, tolerance);
    if (out.length <= MAX_PENCIL_NUMBERS) return out;
    tolerance *= 2;
  }
  // Red de seguridad (no debería llegar): solo los extremos.
  return [
    points[0] ?? 0,
    points[1] ?? 0,
    points[points.length - 2] ?? 0,
    points[points.length - 1] ?? 0,
  ];
}

/**
 * ¿El borrador en (x,y) con ese radio toca la forma? Segmentos para línea/flecha/pincel,
 * borde o interior para rect/elipse, caja aproximada para texto. Suma medio grosor del trazo.
 */
export function shapeHit(shape: Shape, x: number, y: number, radius: number): boolean {
  switch (shape.type) {
    case "pencil":
    case "line":
    case "arrow": {
      const tol = radius + shape.strokeWidth / 2;
      const p: number[] = shape.points;
      const at = (i: number) => p[i] ?? 0;
      if (p.length < 4) return p.length === 2 && Math.hypot(x - at(0), y - at(1)) <= tol;
      for (let i = 0; i + 3 < p.length; i += 2) {
        if (distToSegment(x, y, at(i), at(i + 1), at(i + 2), at(i + 3)) <= tol) return true;
      }
      return false;
    }
    case "rect": {
      const tol = radius + shape.strokeWidth / 2;
      const r = normalRect(shape);
      return (
        x >= r.x - tol && x <= r.x + r.width + tol && y >= r.y - tol && y <= r.y + r.height + tol
      );
    }
    case "ellipse": {
      const tol = radius + shape.strokeWidth / 2;
      const rx = shape.radiusX + tol;
      const ry = shape.radiusY + tol;
      if (rx <= 0 || ry <= 0) return x === shape.x && y === shape.y;
      const dx = (x - shape.x) / rx;
      const dy = (y - shape.y) / ry;
      return dx * dx + dy * dy <= 1;
    }
    case "text": {
      // Caja aproximada: ~0,6 em por letra de la línea más larga y una altura de fontSize por línea.
      const lines = shape.text.split("\n");
      const longest = Math.max(...lines.map((l) => l.length), 1);
      const w = longest * shape.fontSize * 0.6;
      const h = lines.length * shape.fontSize;
      return (
        x >= shape.x - radius &&
        x <= shape.x + w + radius &&
        y >= shape.y - radius &&
        y <= shape.y + h + radius
      );
    }
  }
}

/** Puntero en el escenario -> punto en la imagen. Inversa de «escenario = offset + imagen · escala». */
export function toImagePoint(
  pointer: { x: number; y: number },
  scale: number,
  offset: { x: number; y: number },
): { x: number; y: number } {
  return { x: (pointer.x - offset.x) / scale, y: (pointer.y - offset.y) / scale };
}
