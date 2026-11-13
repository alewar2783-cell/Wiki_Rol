import { describe, expect, it } from "vitest";
import { createHistory } from "@/lib/image-edit/history";
import {
  DEFAULT_FILTERS,
  MAX_PENCIL_NUMBERS,
  MAX_SHAPES,
  type EditorDoc,
  type Shape,
} from "@/lib/image-edit/schema";
import {
  addTextShape,
  beginShape,
  eraseStep,
  extendShape,
  filterGesture,
  filtersStep,
  finishShape,
  textFontSize,
  type Style,
} from "./use-editor-state";

const style: Style = { color: "#ef4444", strokeWidth: 4 };
const emptyDoc: EditorDoc = { annotations: [], filters: DEFAULT_FILTERS };
let n = 0;
const newId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

const lineAt = (id: string, x1: number, y1: number, x2: number, y2: number): Shape => ({
  id,
  type: "line",
  color: "#000000",
  strokeWidth: 4,
  points: [x1, y1, x2, y2],
});

describe("beginShape / extendShape / finishShape", () => {
  it("un trazo de pincel con 3 puntos se confirma como `pencil` con id y estilo", () => {
    let draft = beginShape("pencil", { x: 10, y: 10 }, style);
    expect(draft).not.toBeNull();
    draft = extendShape(draft!, { x: 20, y: 25 });
    draft = extendShape(draft, { x: 40, y: 30 });
    const result = finishShape(emptyDoc, draft, newId);
    expect(result.status).toBe("added");
    expect(result.doc.annotations).toHaveLength(1);
    const shape = result.doc.annotations[0]!;
    expect(shape.type).toBe("pencil");
    expect(shape.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(shape.color).toBe("#ef4444");
    if (shape.type === "pencil") {
      expect(shape.strokeWidth).toBe(4);
      expect(shape.points).toEqual([10, 10, 20, 25, 40, 30]);
    }
  });

  it("un trazo de pincel de un solo punto (clic) se descarta", () => {
    const draft = beginShape("pencil", { x: 5, y: 5 }, style)!;
    const result = finishShape(emptyDoc, draft, newId);
    expect(result.status).toBe("discarded");
    expect(result.doc).toBe(emptyDoc);
  });

  it("un clic sin movimiento con la línea (o la flecha) se descarta", () => {
    for (const tool of ["line", "arrow"] as const) {
      const draft = extendShape(beginShape(tool, { x: 30, y: 30 }, style)!, { x: 30, y: 30 });
      expect(finishShape(emptyDoc, draft, newId).status).toBe("discarded");
    }
  });

  it("la línea arrastrada guarda los dos extremos", () => {
    const draft = extendShape(beginShape("line", { x: 1, y: 2 }, style)!, { x: 50, y: 60 });
    const shape = finishShape(emptyDoc, draft, newId).doc.annotations[0]!;
    expect(shape.type).toBe("line");
    if (shape.type === "line") expect(shape.points).toEqual([1, 2, 50, 60]);
  });

  it("el rectángulo arrastrado hacia arriba y a la izquierda sale con ancho y alto POSITIVOS", () => {
    const draft = extendShape(beginShape("rect", { x: 100, y: 80 }, style)!, { x: 40, y: 30 });
    const shape = draft.shape as Extract<Shape, { type: "rect" }>;
    expect(shape).toMatchObject({ x: 40, y: 30, width: 60, height: 50 });
    const done = finishShape(emptyDoc, draft, newId).doc.annotations[0]!;
    expect(done.type).toBe("rect");
    if (done.type === "rect") {
      expect(done.width).toBeGreaterThan(0);
      expect(done.height).toBeGreaterThan(0);
    }
  });

  it("la elipse se ajusta a la caja arrastrada (centro en el medio, radios positivos)", () => {
    const draft = extendShape(beginShape("ellipse", { x: 100, y: 100 }, style)!, { x: 20, y: 60 });
    expect(draft.shape).toMatchObject({ type: "ellipse", x: 60, y: 80, radiusX: 40, radiusY: 20 });
  });

  it("un rectángulo o una elipse sin arrastrar se descartan", () => {
    for (const tool of ["rect", "ellipse"] as const) {
      const draft = extendShape(beginShape(tool, { x: 9, y: 9 }, style)!, { x: 9, y: 9 });
      expect(finishShape(emptyDoc, draft, newId).status).toBe("discarded");
    }
  });

  it("las herramientas texto y borrador no abren borrador", () => {
    expect(beginShape("text", { x: 0, y: 0 }, style)).toBeNull();
    expect(beginShape("eraser", { x: 0, y: 0 }, style)).toBeNull();
  });

  it("un pincel muy largo se simplifica para caber en el tope de números", () => {
    let draft = beginShape("pencil", { x: 0, y: 0 }, style)!;
    for (let i = 1; i < 1500; i++)
      draft = extendShape(draft, { x: i * 2, y: Math.sin(i / 3) * 40 + 100 });
    const shape = finishShape(emptyDoc, draft, newId).doc.annotations[0]!;
    if (shape.type !== "pencil") throw new Error("debía ser pincel");
    expect(shape.points.length).toBeLessThanOrEqual(MAX_PENCIL_NUMBERS);
  });

  it("la forma 401 se rechaza y el documento queda igual", () => {
    const full: EditorDoc = {
      annotations: Array.from({ length: MAX_SHAPES }, (_, i) => lineAt(`id-${i}`, 0, 0, 10, 10)),
      filters: DEFAULT_FILTERS,
    };
    const draft = extendShape(beginShape("line", { x: 0, y: 0 }, style)!, { x: 40, y: 40 });
    const result = finishShape(full, draft, newId);
    expect(result.status).toBe("full");
    expect(result.doc).toBe(full);
    expect(result.doc.annotations).toHaveLength(MAX_SHAPES);
  });
});

describe("addTextShape", () => {
  it("añade una etiqueta con el color y un tamaño de letra válido", () => {
    const result = addTextShape(emptyDoc, { x: 12, y: 34 }, "Aquí", style, newId);
    expect(result.status).toBe("added");
    const shape = result.doc.annotations[0]!;
    expect(shape).toMatchObject({ type: "text", x: 12, y: 34, text: "Aquí", color: "#ef4444" });
    if (shape.type === "text") expect(shape.fontSize).toBe(textFontSize(4));
  });

  it("un texto vacío o solo espacios se descarta; uno largo se recorta a 200", () => {
    expect(addTextShape(emptyDoc, { x: 0, y: 0 }, "   ", style, newId).status).toBe("discarded");
    const long = addTextShape(emptyDoc, { x: 0, y: 0 }, "a".repeat(500), style, newId);
    const shape = long.doc.annotations[0]!;
    if (shape.type === "text") expect(shape.text).toHaveLength(200);
  });

  it("el texto se guarda tal cual (nunca se interpreta como HTML)", () => {
    const bad = '<img src=x onerror="alert(1)">';
    const shape = addTextShape(emptyDoc, { x: 0, y: 0 }, bad, style, newId).doc.annotations[0]!;
    if (shape.type === "text") expect(shape.text).toBe(bad);
  });

  it("el tamaño de letra siempre cae dentro de 8…200", () => {
    for (const w of [1, 4, 10, 40]) {
      expect(textFontSize(w)).toBeGreaterThanOrEqual(8);
      expect(textFontSize(w)).toBeLessThanOrEqual(200);
    }
  });

  it("la etiqueta 401 se rechaza", () => {
    const full: EditorDoc = {
      annotations: Array.from({ length: MAX_SHAPES }, (_, i) => lineAt(`id-${i}`, 0, 0, 10, 10)),
      filters: DEFAULT_FILTERS,
    };
    expect(addTextShape(full, { x: 0, y: 0 }, "hola", style, newId).status).toBe("full");
  });
});

describe("eraseStep", () => {
  const doc: EditorDoc = {
    annotations: [
      lineAt("a", 0, 0, 100, 0),
      lineAt("b", 0, 200, 100, 200),
      lineAt("c", 0, 400, 100, 400),
    ],
    filters: DEFAULT_FILTERS,
  };

  it("quita solo las formas tocadas y deja un único paso de historial", () => {
    const h0 = createHistory(doc);
    const first = eraseStep(h0, { x: 50, y: 0 }, 5, false);
    expect(first.history.present.annotations.map((s) => s.id)).toEqual(["b", "c"]);
    // el mismo gesto sigue: borra otra forma pero NO abre otro paso
    const second = eraseStep(first.history, { x: 50, y: 200 }, 5, true);
    expect(second.history.present.annotations.map((s) => s.id)).toEqual(["c"]);
    expect(second.history.past).toHaveLength(1);
    expect(second.history.past[0]).toBe(doc);
  });

  it("si no toca nada devuelve el mismo historial y no gasta un paso", () => {
    const h0 = createHistory(doc);
    const result = eraseStep(h0, { x: 50, y: 300 }, 5, false);
    expect(result.history).toBe(h0);
    expect(result.touched).toBe(false);
  });

  it("un gesto nuevo (continuing = false) abre su propio paso", () => {
    const h0 = createHistory(doc);
    const first = eraseStep(h0, { x: 50, y: 0 }, 5, false);
    const second = eraseStep(first.history, { x: 50, y: 200 }, 5, false);
    expect(second.history.past).toHaveLength(2);
  });
});

describe("filtersStep", () => {
  it("un cambio de filtros es un paso; los que siguen en el mismo gesto lo reemplazan", () => {
    const h0 = createHistory(emptyDoc);
    const a = filtersStep(h0, { ...DEFAULT_FILTERS, brightness: 0.1 }, false);
    const b = filtersStep(a, { ...DEFAULT_FILTERS, brightness: 0.2 }, true);
    const c = filtersStep(b, { ...DEFAULT_FILTERS, brightness: 0.3 }, true);
    expect(c.past).toHaveLength(1);
    expect(c.present.filters.brightness).toBe(0.3);
    expect(c.present.annotations).toBe(emptyDoc.annotations);
    const d = filtersStep(c, { ...DEFAULT_FILTERS, contrast: 20 }, false);
    expect(d.past).toHaveLength(2);
  });
});

describe("filtersStep sin cambios", () => {
  it("un cambio idéntico (p. ej. «Restablecer» con todo en su valor) no abre paso ni toca el historial", () => {
    const h0 = createHistory(emptyDoc);
    expect(filtersStep(h0, { ...DEFAULT_FILTERS }, false)).toBe(h0);
    const a = filtersStep(h0, { ...DEFAULT_FILTERS, sepia: true }, false);
    expect(filtersStep(a, { ...DEFAULT_FILTERS, sepia: true }, true)).toBe(a);
  });
});

describe("filterGesture (qué cambios de filtro forman un solo paso)", () => {
  const f = DEFAULT_FILTERS;
  it("el mismo deslizador dentro de la ventana continúa el gesto", () => {
    const first = filterGesture(null, f, { ...f, brightness: 0.1 }, 1000);
    expect(first.continuing).toBe(false);
    const second = filterGesture(
      first.gesture,
      { ...f, brightness: 0.1 },
      { ...f, brightness: 0.2 },
      1200,
    );
    expect(second.continuing).toBe(true);
  });

  it("otro deslizador (otra clave) abre un paso nuevo aunque sea dentro de la ventana", () => {
    const first = filterGesture(null, f, { ...f, brightness: 0.1 }, 1000);
    const other = filterGesture(
      first.gesture,
      { ...f, brightness: 0.1 },
      { ...f, contrast: 10, brightness: 0.1 },
      1100,
    );
    expect(other.continuing).toBe(false);
  });

  it("pasada la ventana (600 ms) abre un paso nuevo", () => {
    const first = filterGesture(null, f, { ...f, hue: 5 }, 1000);
    expect(filterGesture(first.gesture, { ...f, hue: 5 }, { ...f, hue: 6 }, 1601).continuing).toBe(
      false,
    );
    expect(filterGesture(first.gesture, { ...f, hue: 5 }, { ...f, hue: 6 }, 1599).continuing).toBe(
      true,
    );
  });

  it("un cambio de varias claves a la vez (restablecer) nunca continúa ni deja gesto abierto", () => {
    const first = filterGesture(null, f, { ...f, hue: 5 }, 1000);
    const reset = filterGesture(first.gesture, { ...f, hue: 5, sepia: true }, f, 1100);
    expect(reset.continuing).toBe(false);
    const after = filterGesture(reset.gesture, f, { ...f, hue: 9 }, 1150);
    expect(after.continuing).toBe(false);
  });

  it("un gesto de borrador (u otro que no es de filtros) no se mezcla con filtros", () => {
    expect(filterGesture({ kind: "erase", at: 1000 }, f, { ...f, hue: 5 }, 1050).continuing).toBe(
      false,
    );
  });
});
