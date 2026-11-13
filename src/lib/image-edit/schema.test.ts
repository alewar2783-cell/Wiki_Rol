import { describe, expect, it } from "vitest";
import {
  DEFAULT_FILTERS,
  jsonbTextBytes,
  MAX_SHAPES,
  parseDoc,
  type EditorDoc,
  type Shape,
} from "./schema";

const SIZE = { width: 800, height: 600 };
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const shapes: Shape[] = [
  { id: uuid(1), type: "pencil", color: "#ff0000", strokeWidth: 4, points: [1, 2, 3, 4, 5, 6] },
  { id: uuid(2), type: "line", color: "#00ff00", strokeWidth: 2, points: [0, 0, 100, 100] },
  { id: uuid(3), type: "arrow", color: "#0000ff", strokeWidth: 6, points: [10, 10, 200, 50] },
  {
    id: uuid(4),
    type: "rect",
    color: "#123456",
    strokeWidth: 3,
    x: 10,
    y: 20,
    width: 100,
    height: 50,
  },
  {
    id: uuid(5),
    type: "ellipse",
    color: "#abcdef",
    strokeWidth: 3,
    x: 300,
    y: 300,
    radiusX: 40,
    radiusY: 20,
  },
  { id: uuid(6), type: "text", color: "#000000", x: 50, y: 60, text: "Hola", fontSize: 24 },
];

const doc = (over: Partial<EditorDoc> = {}) => ({
  annotations: shapes,
  filters: DEFAULT_FILTERS,
  ...over,
});
const withShape = (s: Record<string, unknown>) => doc({ annotations: [s as unknown as Shape] });
const withFilters = (f: Record<string, unknown>) =>
  doc({ filters: { ...DEFAULT_FILTERS, ...f } as never });

describe("parseDoc", () => {
  it("acepta un documento con una forma de cada tipo", () => {
    const r = parseDoc(doc(), SIZE);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.doc.annotations).toHaveLength(6);
  });

  it("rechaza más de MAX_SHAPES formas", () => {
    const many = Array.from({ length: MAX_SHAPES + 1 }, (_, i) => ({
      ...shapes[1],
      id: uuid(i + 1),
    }));
    expect(parseDoc(doc({ annotations: many as Shape[] }), SIZE).ok).toBe(false);
    expect(parseDoc(doc({ annotations: many.slice(0, MAX_SHAPES) as Shape[] }), SIZE).ok).toBe(
      true,
    );
  });

  it("rechaza un pincel con más de 2 000 números", () => {
    const points = Array.from({ length: 2002 }, () => 1);
    expect(parseDoc(withShape({ ...shapes[0], points }), SIZE).ok).toBe(false);
    expect(parseDoc(withShape({ ...shapes[0], points: points.slice(0, 2000) }), SIZE).ok).toBe(
      true,
    );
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

describe("parseDoc: redondeo y tope de tamaño", () => {
  it("redondea cada coordenada y medida a 1 decimal", () => {
    const r = parseDoc(
      doc({
        annotations: [
          { ...shapes[0], points: [1.234, 2.256, 3.049, 4.051], strokeWidth: 4.04 },
          { ...shapes[1], points: [0.04, 0.06, 100.449, 100.451] },
          { ...shapes[3], x: 10.123, y: 20.987, width: 100.555, height: 50.049 },
          { ...shapes[4], x: 300.31, y: 300.38, radiusX: 40.049, radiusY: 20.051 },
          { ...shapes[5], x: 50.55, y: 60.44, fontSize: 24.26 },
        ] as Shape[],
      }),
      SIZE,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const [pencil, line, rect, ellipse, text] = r.doc.annotations;
    expect(pencil).toMatchObject({ points: [1.2, 2.3, 3, 4.1], strokeWidth: 4 });
    expect(line).toMatchObject({ points: [0, 0.1, 100.4, 100.5] });
    expect(rect).toMatchObject({ x: 10.1, y: 21, width: 100.6, height: 50 });
    expect(ellipse).toMatchObject({ x: 300.3, y: 300.4, radiusX: 40, radiusY: 20.1 });
    expect(text).toMatchObject({ x: 50.6, y: 60.4, fontSize: 24.3 });
  });

  it("un rect recortado no se sale de la imagen por el redondeo", () => {
    const r = parseDoc(withShape({ ...shapes[3], x: 799.96, y: 0, width: 50, height: 10 }), SIZE);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const rect = r.doc.annotations[0] as Extract<Shape, { type: "rect" }>;
    expect(rect.x + rect.width).toBeLessThanOrEqual(800);
  });

  it("un documento típico pasa", () => {
    expect(parseDoc(doc(), SIZE)).toMatchObject({ ok: true });
  });

  it("40 trazos largos (el máximo por trazo) pasan, 400 no: motivo 'too_large'", () => {
    const stroke = (n: number): Shape => ({
      id: uuid(n),
      type: "pencil",
      color: "#ff0000",
      strokeWidth: 4,
      // 2000 números con 4 cifras: ~ 7 bytes cada uno en el texto de jsonb
      points: Array.from({ length: 2000 }, (_, i) => 100 + ((i * 7) % 600) + 0.5),
    });
    const few = Array.from({ length: 10 }, (_, i) => stroke(i + 1));
    const many = Array.from({ length: 400 }, (_, i) => stroke(i + 1));
    expect(parseDoc(doc({ annotations: few }), SIZE).ok).toBe(true);
    const r = parseDoc(doc({ annotations: many }), SIZE);
    expect(r).toEqual({ ok: false, reason: "too_large" });
  });

  it("lo que pasa el tope cabe en el CHECK de la base (< 262144 bytes de jsonb::text)", () => {
    // El peor documento que el tope deja pasar: trazos de números de un dígito (el texto de jsonb añade un espacio
    // por cada coma, ~ +50 %) y etiquetas con acentos (2 bytes por letra en UTF-8).
    const dense = (n: number): Shape => ({
      id: uuid(n),
      type: "pencil",
      color: "#ff0000",
      strokeWidth: 4,
      points: Array.from({ length: 2000 }, () => 1),
    });
    for (const count of [30, 40, 50, 60, 80, 100, 400]) {
      const annotations = Array.from({ length: count }, (_, i) => dense(i + 1));
      const r = parseDoc(doc({ annotations }), SIZE);
      if (r.ok) expect(jsonbTextBytes(r.doc.annotations)).toBeLessThan(262144);
    }
    const accents = Array.from({ length: 400 }, (_, i) => ({
      ...shapes[5],
      id: uuid(i + 1),
      text: "ñ".repeat(200),
    })) as Shape[];
    const r = parseDoc(doc({ annotations: accents }), SIZE);
    if (r.ok) expect(jsonbTextBytes(r.doc.annotations)).toBeLessThan(262144);
    else expect(r).toEqual({ ok: false, reason: "too_large" });
  });

  it("un fallo de forma da motivo 'invalid'", () => {
    expect(parseDoc(null, SIZE)).toEqual({ ok: false, reason: "invalid" });
    expect(parseDoc(withShape({ ...shapes[1], color: "red" }), SIZE)).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});

describe("jsonbTextBytes", () => {
  it("cuenta como el texto de jsonb: coma y dos puntos llevan un espacio, y los acentos pesan 2 bytes", () => {
    expect(jsonbTextBytes([])).toBe(2);
    expect(jsonbTextBytes([1, 2])).toBe("[1, 2]".length);
    expect(jsonbTextBytes([{ a: 1, b: "ñ" }])).toBe(
      new TextEncoder().encode('[{"a": 1, "b": "ñ"}]').length,
    );
    expect(jsonbTextBytes([{ a: [], b: {}, c: true, d: null }])).toBe(
      '[{"a": [], "b": {}, "c": true, "d": null}]'.length,
    );
  });
});
