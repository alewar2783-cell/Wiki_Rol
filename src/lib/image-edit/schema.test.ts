import { describe, expect, it } from "vitest";
import { DEFAULT_FILTERS, MAX_SHAPES, parseDoc, type EditorDoc, type Shape } from "./schema";

const SIZE = { width: 800, height: 600 };
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const shapes: Shape[] = [
  { id: uuid(1), type: "pencil", color: "#ff0000", strokeWidth: 4, points: [1, 2, 3, 4, 5, 6] },
  { id: uuid(2), type: "line", color: "#00ff00", strokeWidth: 2, points: [0, 0, 100, 100] },
  { id: uuid(3), type: "arrow", color: "#0000ff", strokeWidth: 6, points: [10, 10, 200, 50] },
  { id: uuid(4), type: "rect", color: "#123456", strokeWidth: 3, x: 10, y: 20, width: 100, height: 50 },
  { id: uuid(5), type: "ellipse", color: "#abcdef", strokeWidth: 3, x: 300, y: 300, radiusX: 40, radiusY: 20 },
  { id: uuid(6), type: "text", color: "#000000", x: 50, y: 60, text: "Hola", fontSize: 24 },
];

const doc = (over: Partial<EditorDoc> = {}) => ({ annotations: shapes, filters: DEFAULT_FILTERS, ...over });
const withShape = (s: Record<string, unknown>) => doc({ annotations: [s as unknown as Shape] });
const withFilters = (f: Record<string, unknown>) => doc({ filters: { ...DEFAULT_FILTERS, ...f } as never });

describe("parseDoc", () => {
  it("acepta un documento con una forma de cada tipo", () => {
    const r = parseDoc(doc(), SIZE);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.doc.annotations).toHaveLength(6);
  });

  it("rechaza más de MAX_SHAPES formas", () => {
    const many = Array.from({ length: MAX_SHAPES + 1 }, (_, i) => ({ ...shapes[1], id: uuid(i + 1) }));
    expect(parseDoc(doc({ annotations: many as Shape[] }), SIZE).ok).toBe(false);
    expect(parseDoc(doc({ annotations: many.slice(0, MAX_SHAPES) as Shape[] }), SIZE).ok).toBe(true);
  });

  it("rechaza un pincel con más de 2 000 números", () => {
    const points = Array.from({ length: 2002 }, () => 1);
    expect(parseDoc(withShape({ ...shapes[0], points }), SIZE).ok).toBe(false);
    expect(parseDoc(withShape({ ...shapes[0], points: points.slice(0, 2000) }), SIZE).ok).toBe(true);
  });

  it("rechaza una línea que no tiene exactamente 4 números", () => {
    expect(parseDoc(withShape({ ...shapes[1], points: [0, 0, 1, 1, 2, 2] }), SIZE).ok).toBe(false);
    expect(parseDoc(withShape({ ...shapes[1], points: [0, 0, 1] }), SIZE).ok).toBe(false);
    expect(parseDoc(withShape({ ...shapes[2], points: [0, 0, 1, 1, 2, 2] }), SIZE).ok).toBe(false);
  });

  it("rechaza colores que no son #rrggbb en minúsculas", () => {
    expect(parseDoc(withShape({ ...shapes[1], color: "red" }), SIZE).ok).toBe(false);
    expect(parseDoc(withShape({ ...shapes[1], color: "#FFF" }), SIZE).ok).toBe(false);
    expect(parseDoc(withShape({ ...shapes[1], color: "#FFFFFF" }), SIZE).ok).toBe(false);
  });

  it("rechaza texto de más de 200 caracteres", () => {
    expect(parseDoc(withShape({ ...shapes[5], text: "a".repeat(201) }), SIZE).ok).toBe(false);
    expect(parseDoc(withShape({ ...shapes[5], text: "a".repeat(200) }), SIZE).ok).toBe(true);
  });

  it("rechaza coordenadas no finitas", () => {
    expect(parseDoc(withShape({ ...shapes[3], x: NaN }), SIZE).ok).toBe(false);
    expect(parseDoc(withShape({ ...shapes[3], x: Infinity }), SIZE).ok).toBe(false);
    expect(parseDoc(withShape({ ...shapes[0], points: [1, 2, NaN, 4] }), SIZE).ok).toBe(false);
  });

  it("rechaza un grosor mayor de 40", () => {
    expect(parseDoc(withShape({ ...shapes[1], strokeWidth: 41 }), SIZE).ok).toBe(false);
    expect(parseDoc(withShape({ ...shapes[1], strokeWidth: 40 }), SIZE).ok).toBe(true);
  });

  it("rechaza filtros fuera de rango", () => {
    expect(parseDoc(withFilters({ brightness: 2 }), SIZE).ok).toBe(false);
    expect(parseDoc(withFilters({ pixelate: 1 }), SIZE).ok).toBe(false);
    expect(parseDoc(withFilters({ posterize: 33 }), SIZE).ok).toBe(false);
    expect(parseDoc(withFilters({ tint: { color: "#ff0000", amount: 1.1 } }), SIZE).ok).toBe(false);
  });

  it("acepta filtros en los extremos de su rango", () => {
    const ok = withFilters({
      brightness: -1,
      contrast: 100,
      saturation: 1,
      hue: -180,
      sepia: true,
      grayscale: true,
      pixelate: 40,
      posterize: 2,
      tint: { color: "#ff0000", amount: 1 },
    });
    expect(parseDoc(ok, SIZE).ok).toBe(true);
  });

  it("recorta las coordenadas a la imagen", () => {
    const r = parseDoc(
      doc({
        annotations: [
          { ...shapes[3], x: -50, y: 99999, width: 100, height: 50 },
          { ...shapes[0], points: [-50, 99999, 99999, -1] },
          { ...shapes[1], points: [-50, 10, 99999, 700] },
          { ...shapes[4], x: -5, y: 9999 },
          { ...shapes[5], x: 99999, y: -3 },
        ] as Shape[],
      }),
      SIZE,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const [rect, pencil, line, ellipse, text] = r.doc.annotations;
    expect(rect).toMatchObject({ x: 0, y: 600 });
    expect(pencil).toMatchObject({ points: [0, 600, 800, 0] });
    expect(line).toMatchObject({ points: [0, 10, 800, 600] });
    expect(ellipse).toMatchObject({ x: 0, y: 600 });
    expect(text).toMatchObject({ x: 800, y: 0 });
  });

  it("rechaza entradas que no son un documento", () => {
    expect(parseDoc(undefined, SIZE).ok).toBe(false);
    expect(parseDoc(null, SIZE).ok).toBe(false);
    expect(parseDoc("hola", SIZE).ok).toBe(false);
  });
});

describe("DEFAULT_FILTERS", () => {
  it("pasa su propio esquema, todo apagado", () => {
    expect(DEFAULT_FILTERS.tint).toBeNull();
    const r = parseDoc({ annotations: [], filters: DEFAULT_FILTERS }, SIZE);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.doc.filters).toEqual(DEFAULT_FILTERS);
  });
});
