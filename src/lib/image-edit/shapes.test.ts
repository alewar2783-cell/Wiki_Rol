import { describe, expect, it } from "vitest";
import type { Shape } from "./schema";
import { MAX_PENCIL_NUMBERS } from "./schema";
import { fitPencil, shapeHit, shapeNode, simplifyPoints, toImagePoint } from "./shapes";

const ID = "11111111-1111-4111-8111-111111111111";

const line: Shape = {
  id: ID,
  type: "line",
  color: "#ff0000",
  strokeWidth: 4,
  points: [0, 0, 100, 0],
};
const arrow: Shape = {
  id: ID,
  type: "arrow",
  color: "#00ff00",
  strokeWidth: 6,
  points: [10, 10, 90, 10],
};
const rect: Shape = {
  id: ID,
  type: "rect",
  color: "#0000ff",
  strokeWidth: 2,
  x: 10,
  y: 20,
  width: 100,
  height: 50,
};
const ellipse: Shape = {
  id: ID,
  type: "ellipse",
  color: "#123456",
  strokeWidth: 3,
  x: 50,
  y: 50,
  radiusX: 30,
  radiusY: 20,
};
const text: Shape = {
  id: ID,
  type: "text",
  color: "#abcdef",
  x: 5,
  y: 6,
  text: "Hola",
  fontSize: 20,
};
const pencil: Shape = {
  id: ID,
  type: "pencil",
  color: "#111111",
  strokeWidth: 5,
  points: [0, 0, 10, 10, 20, 0],
};

describe("shapeNode", () => {
  it("pencil es una Line suavizada con extremos redondos", () => {
    const n = shapeNode(pencil);
    expect(n.component).toBe("Line");
    expect(n.props).toMatchObject({
      points: [0, 0, 10, 10, 20, 0],
      stroke: "#111111",
      strokeWidth: 5,
      tension: 0.4,
      lineCap: "round",
      lineJoin: "round",
    });
  });

  it("line es una Line recta sin tensión", () => {
    const n = shapeNode(line);
    expect(n.component).toBe("Line");
    expect(n.props).toMatchObject({ points: [0, 0, 100, 0], stroke: "#ff0000", strokeWidth: 4 });
    expect(n.props.tension).toBeUndefined();
  });

  it("arrow es una Arrow con la punta del mismo color", () => {
    const n = shapeNode(arrow);
    expect(n.component).toBe("Arrow");
    expect(n.props).toMatchObject({
      points: [10, 10, 90, 10],
      stroke: "#00ff00",
      fill: "#00ff00",
      strokeWidth: 6,
    });
  });

  it("rect es un Rect sin relleno", () => {
    const n = shapeNode(rect);
    expect(n.component).toBe("Rect");
    expect(n.props).toMatchObject({
      x: 10,
      y: 20,
      width: 100,
      height: 50,
      stroke: "#0000ff",
      strokeWidth: 2,
    });
    expect(n.props.fill).toBeUndefined();
  });

  it("rect con ancho/alto negativos (tras recortar) sale normalizado a positivos", () => {
    // x=800, width=-100 significa el tramo 700–800; y=300, height=-40 el tramo 260–300
    const n = shapeNode({ ...rect, x: 800, width: -100, y: 300, height: -40 });
    expect(n.props).toMatchObject({ x: 700, width: 100, y: 260, height: 40 });
  });

  it("ellipse es una Ellipse con sus radios", () => {
    const n = shapeNode(ellipse);
    expect(n.component).toBe("Ellipse");
    expect(n.props).toMatchObject({
      x: 50,
      y: 50,
      radiusX: 30,
      radiusY: 20,
      stroke: "#123456",
      strokeWidth: 3,
    });
  });

  it("text es un Text relleno con el color y el tamaño", () => {
    const n = shapeNode(text);
    expect(n.component).toBe("Text");
    expect(n.props).toMatchObject({ x: 5, y: 6, text: "Hola", fontSize: 20, fill: "#abcdef" });
  });

  it("no comparte el arreglo de puntos con la forma (no se puede mutar el original)", () => {
    const n = shapeNode(pencil);
    expect(n.props.points).not.toBe((pencil as { points: number[] }).points);
  });
});

describe("simplifyPoints", () => {
  it("una recta con 100 puntos intermedios deja solo los extremos (4 números)", () => {
    const pts: number[] = [];
    for (let i = 0; i <= 101; i++) pts.push(i, i * 2);
    const out = simplifyPoints(pts, 0.5);
    expect(out).toEqual([0, 0, 101, 202]);
  });

  it("conserva una esquina marcada", () => {
    const out = simplifyPoints([0, 0, 50, 0, 100, 0, 100, 50, 100, 100], 1);
    expect(out).toEqual([0, 0, 100, 0, 100, 100]);
  });

  it("con pocos puntos devuelve una copia igual", () => {
    expect(simplifyPoints([1, 2, 3, 4], 5)).toEqual([1, 2, 3, 4]);
    expect(simplifyPoints([1, 2], 5)).toEqual([1, 2]);
  });

  it("un trazo cerrado (primero = último) no se colapsa en un punto", () => {
    const out = simplifyPoints([0, 0, 100, 0, 100, 100, 0, 100, 0, 0], 1);
    expect(out.length).toBeGreaterThan(4);
  });
});

describe("fitPencil", () => {
  it("5 000 puntos aleatorios entran en el tope y conservan primero y último", () => {
    const pts: number[] = [];
    // generador determinista para que el test no sea intermitente
    let seed = 42;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let i = 0; i < 5000; i++) pts.push(rnd() * 1000, rnd() * 1000);
    const out = fitPencil(pts);
    expect(out.length).toBeLessThanOrEqual(MAX_PENCIL_NUMBERS);
    expect(out.length % 2).toBe(0);
    expect(out.slice(0, 2)).toEqual(pts.slice(0, 2));
    expect(out.slice(-2)).toEqual(pts.slice(-2));
  });

  it("un trazo corto no se toca", () => {
    const pts = [0, 0, 5, 5, 10, 0];
    expect(fitPencil(pts)).toEqual(pts);
  });
});

describe("shapeHit", () => {
  it("punto sobre una línea con radio 4 -> true; a 30 px -> false", () => {
    expect(shapeHit(line, 50, 1, 4)).toBe(true);
    expect(shapeHit(line, 50, 30, 4)).toBe(false);
  });

  it("más allá de los extremos de la línea no toca", () => {
    expect(shapeHit(line, 140, 0, 4)).toBe(false);
  });

  it("flecha y pincel se tratan como segmentos", () => {
    expect(shapeHit(arrow, 50, 12, 4)).toBe(true);
    expect(shapeHit(arrow, 50, 60, 4)).toBe(false);
    expect(shapeHit(pencil, 5, 5, 3)).toBe(true);
    expect(shapeHit(pencil, 100, 100, 3)).toBe(false);
  });

  it("un pincel de un solo punto se toca por cercanía", () => {
    const dot: Shape = { ...pencil, points: [10, 10] } as Shape;
    expect(shapeHit(dot, 12, 10, 3)).toBe(true);
    expect(shapeHit(dot, 60, 10, 3)).toBe(false);
  });

  it("rect: dentro del borde -> true, lejos -> false", () => {
    expect(shapeHit(rect, 50, 40, 4)).toBe(true); // interior
    expect(shapeHit(rect, 9, 20, 4)).toBe(true); // junto al borde, por fuera
    expect(shapeHit(rect, 300, 300, 4)).toBe(false);
  });

  it("rect con ancho/alto negativos se trata como el tramo normalizado", () => {
    const neg: Shape = { ...rect, x: 800, width: -100, y: 300, height: -40 } as Shape;
    expect(shapeHit(neg, 750, 280, 4)).toBe(true);
    expect(shapeHit(neg, 850, 280, 4)).toBe(false);
  });

  it("elipse: centro y borde -> true, lejos -> false", () => {
    expect(shapeHit(ellipse, 50, 50, 4)).toBe(true);
    expect(shapeHit(ellipse, 80, 50, 4)).toBe(true);
    expect(shapeHit(ellipse, 200, 200, 4)).toBe(false);
  });

  it("texto: dentro de su caja -> true, fuera -> false", () => {
    expect(shapeHit(text, 10, 10, 2)).toBe(true);
    expect(shapeHit(text, 400, 400, 2)).toBe(false);
  });
});

describe("toImagePoint", () => {
  it("invierte «posición en pantalla = offset + imagen * escala»", () => {
    const scale = 0.5;
    const offset = { x: 10, y: 20 };
    const image = { x: 300, y: 80 };
    const stage = { x: offset.x + image.x * scale, y: offset.y + image.y * scale };
    expect(toImagePoint(stage, scale, offset)).toEqual(image);
  });

  it("con escala 0,5 y offset (10,20): el puntero (60,70) es el punto (100,100)", () => {
    expect(toImagePoint({ x: 60, y: 70 }, 0.5, { x: 10, y: 20 })).toEqual({ x: 100, y: 100 });
  });
});
