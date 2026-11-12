import { useCallback, useMemo, useRef, useState } from "react";
import {
  canRedo as historyCanRedo,
  canUndo as historyCanUndo,
  commit,
  createHistory,
  redo as historyRedo,
  undo as historyUndo,
  type History,
} from "@/lib/image-edit/history";
import {
  MAX_PENCIL_NUMBERS,
  MAX_SHAPES,
  MAX_TEXT,
  type EditorDoc,
  type Filters,
  type Shape,
} from "@/lib/image-edit/schema";
import { fitPencil, shapeHit } from "@/lib/image-edit/shapes";

// F9a: estado del editor de imágenes (documento + historial + herramienta + borrador).
// La lógica vive en funciones PURAS (`beginShape`, `extendShape`, `finishShape`, `eraseStep`…): el hook solo
// las conecta con React. Todas las medidas están en píxeles de la IMAGEN.

export type Tool = "pencil" | "line" | "arrow" | "rect" | "ellipse" | "text" | "eraser";
export const TOOLS: Tool[] = ["pencil", "line", "arrow", "rect", "ellipse", "text", "eraser"];

export type Point = { x: number; y: number };
export type Style = { color: string; strokeWidth: number };
/** Forma en curso + el punto donde empezó el gesto (el rectángulo y la elipse se miden desde ahí). */
export type DraftState = { shape: Shape; origin: Point };
/** Qué pasó al confirmar: se añadió, se descartó (muy pequeña) o se rechazó por el tope de formas. */
export type StepStatus = "added" | "discarded" | "full";
export type StepResult = { doc: EditorDoc; status: StepStatus };

/** Un trazo a mano alzada deja de crecer aquí (el tope real se aplica al confirmar con `fitPencil`). */
const MAX_DRAFT_NUMBERS = MAX_PENCIL_NUMBERS * 10;
/** Debajo de esta distancia (px de imagen) un trazo o una caja cuenta como «solo un clic». */
const MIN_DRAG = 2;
/** Ventana en la que los cambios seguidos de un deslizador cuentan como un solo paso del historial. */
const FILTER_GESTURE_MS = 600;
const DRAFT_ID = "draft";

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

/** Tamaño de letra del texto según el grosor elegido (siempre dentro de 8…200 del esquema). */
export function textFontSize(strokeWidth: number): number {
  return clamp(Math.round(strokeWidth * 6), 12, 200);
}

/** Abre el borrador de una forma. Texto y borrador no tienen borrador: devuelven `null`. */
export function beginShape(tool: Tool, p: Point, style: Style): DraftState | null {
  const base = { id: DRAFT_ID, color: style.color, strokeWidth: style.strokeWidth };
  const origin = { x: p.x, y: p.y };
  switch (tool) {
    case "pencil":
      return { origin, shape: { ...base, type: "pencil", points: [p.x, p.y] } };
    case "line":
      return { origin, shape: { ...base, type: "line", points: [p.x, p.y, p.x, p.y] } };
    case "arrow":
      return { origin, shape: { ...base, type: "arrow", points: [p.x, p.y, p.x, p.y] } };
    case "rect":
      return { origin, shape: { ...base, type: "rect", x: p.x, y: p.y, width: 0, height: 0 } };
    case "ellipse":
      return {
        origin,
        shape: { ...base, type: "ellipse", x: p.x, y: p.y, radiusX: 0, radiusY: 0 },
      };
    case "text":
    case "eraser":
      return null;
  }
}

/** Mueve el borrador al punto `p`. Rectángulo y elipse salen siempre con medidas positivas. */
export function extendShape(draft: DraftState, p: Point): DraftState {
  const { shape, origin } = draft;
  switch (shape.type) {
    case "pencil": {
      const n = shape.points.length;
      if (n >= MAX_DRAFT_NUMBERS) return draft;
      const dx = p.x - (shape.points[n - 2] ?? p.x);
      const dy = p.y - (shape.points[n - 1] ?? p.y);
      // Un punto a menos de 1 px del anterior no aporta nada al trazo.
      if (Math.hypot(dx, dy) < 1) return draft;
      return { origin, shape: { ...shape, points: [...shape.points, p.x, p.y] } };
    }
    case "line":
    case "arrow":
      return { origin, shape: { ...shape, points: [origin.x, origin.y, p.x, p.y] } };
    case "rect":
      return {
        origin,
        shape: {
          ...shape,
          x: Math.min(origin.x, p.x),
          y: Math.min(origin.y, p.y),
          width: Math.abs(p.x - origin.x),
          height: Math.abs(p.y - origin.y),
        },
      };
    case "ellipse":
      return {
        origin,
        shape: {
          ...shape,
          x: (origin.x + p.x) / 2,
          y: (origin.y + p.y) / 2,
          radiusX: Math.abs(p.x - origin.x) / 2,
          radiusY: Math.abs(p.y - origin.y) / 2,
        },
      };
    case "text":
      return draft;
  }
}

const newUuid = () => crypto.randomUUID();

/** ¿La forma es demasiado pequeña para ser intencionada (un simple clic)? */
function isTiny(shape: Shape): boolean {
  switch (shape.type) {
    case "pencil":
      return shape.points.length < 4;
    case "line":
    case "arrow": {
      const [x1, y1, x2, y2] = shape.points;
      return Math.hypot(x2 - x1, y2 - y1) < MIN_DRAG;
    }
    case "rect":
      return Math.max(shape.width, shape.height) < MIN_DRAG;
    case "ellipse":
      return Math.max(shape.radiusX, shape.radiusY) * 2 < MIN_DRAG;
    case "text":
      return shape.text.trim() === "";
  }
}

/**
 * Confirma el borrador: le pone un id, simplifica el pincel para que quepa en el tope y descarta lo diminuto.
 * Con `MAX_SHAPES` formas ya puestas no admite otra (`status: "full"`, documento sin cambios).
 */
export function finishShape(
  doc: EditorDoc,
  draft: DraftState,
  newId: () => string = newUuid,
): StepResult {
  const { shape } = draft;
  if (isTiny(shape)) return { doc, status: "discarded" };
  if (doc.annotations.length >= MAX_SHAPES) return { doc, status: "full" };
  const done: Shape =
    shape.type === "pencil" ? { ...shape, points: fitPencil(shape.points) } : shape;
  return {
    doc: { ...doc, annotations: [...doc.annotations, { ...done, id: newId() }] },
    status: "added",
  };
}

/** Añade una etiqueta de texto (recortada a `MAX_TEXT`). Vacía se descarta. El texto nunca se interpreta como HTML. */
export function addTextShape(
  doc: EditorDoc,
  p: Point,
  text: string,
  style: Style,
  newId: () => string = newUuid,
): StepResult {
  const shape: Shape = {
    id: DRAFT_ID,
    type: "text",
    color: style.color,
    x: p.x,
    y: p.y,
    text: text.slice(0, MAX_TEXT),
    fontSize: textFontSize(style.strokeWidth),
  };
  if (isTiny(shape)) return { doc, status: "discarded" };
  if (doc.annotations.length >= MAX_SHAPES) return { doc, status: "full" };
  return {
    doc: { ...doc, annotations: [...doc.annotations, { ...shape, id: newId() }] },
    status: "added",
  };
}

/** Quita del documento las formas que el borrador toca; si no toca ninguna devuelve el mismo documento. */
export function eraseAt(doc: EditorDoc, p: Point, radius: number): EditorDoc {
  const kept = doc.annotations.filter((s) => !shapeHit(s, p.x, p.y, radius));
  return kept.length === doc.annotations.length ? doc : { ...doc, annotations: kept };
}

/** Cambia el presente sin abrir un paso nuevo en el historial (el gesto sigue). */
function replacePresent(history: History, next: EditorDoc): History {
  return { ...history, present: next };
}

/**
 * Un paso de borrador. `continuing` = el gesto (arrastrar el borrador) ya abrió su paso de historial:
 * entonces solo se reemplaza el presente; así todo el gesto se deshace de una vez.
 */
export function eraseStep(
  history: History,
  p: Point,
  radius: number,
  continuing: boolean,
): { history: History; touched: boolean } {
  const next = eraseAt(history.present, p, radius);
  if (next === history.present) return { history, touched: false };
  return {
    history: continuing ? replacePresent(history, next) : commit(history, next),
    touched: true,
  };
}

/** Cambio de filtros: un paso, o (si `continuing`) sigue el mismo gesto de un deslizador. */
export function filtersStep(history: History, filters: Filters, continuing: boolean): History {
  // Mismos valores (p. ej. «Restablecer» con todo ya apagado): no hay nada que registrar.
  if (JSON.stringify(filters) === JSON.stringify(history.present.filters)) return history;
  const next: EditorDoc = { ...history.present, filters };
  return continuing ? replacePresent(history, next) : commit(history, next);
}

export type Gesture =
  { kind: "erase"; at: number } | { kind: "filters"; key: keyof Filters | null; at: number };

/** Claves de `Filters` cuyo valor cambió entre `a` y `b`. */
function changedFilterKeys(a: Filters, b: Filters): Array<keyof Filters> {
  return (Object.keys(b) as Array<keyof Filters>).filter(
    (k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]),
  );
}

/**
 * ¿Este cambio de filtros sigue el gesto anterior? Solo si es el MISMO deslizador (una sola clave cambiada y
 * es la del gesto) y pasó menos de `FILTER_GESTURE_MS`. Devuelve también el gesto que queda abierto.
 */
export function filterGesture(
  gesture: Gesture | null,
  previous: Filters,
  next: Filters,
  now: number,
): { continuing: boolean; gesture: Gesture } {
  const changed = changedFilterKeys(previous, next);
  const key = changed.length === 1 ? (changed[0] ?? null) : null;
  const continuing =
    gesture?.kind === "filters" &&
    key !== null &&
    gesture.key === key &&
    now - gesture.at < FILTER_GESTURE_MS;
  return { continuing, gesture: { kind: "filters", key, at: now } };
}

/** Estado completo del editor. Task 10 lo crea una vez y se lo pasa a `EditorStage`, `Toolbar` y `FilterPanel`. */
export function useEditorState(initial: EditorDoc) {
  const [initialDoc] = useState(initial);
  const [history, setHistory] = useState<History>(() => createHistory(initial));
  const [tool, setToolState] = useState<Tool>("pencil");
  const [color, setColor] = useState("#ef4444");
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [draftState, setDraftState] = useState<DraftState | null>(null);

  // Espejos síncronos: los eventos de puntero llegan más rápido que los renders.
  const historyRef = useRef(history);
  const draftRef = useRef<DraftState | null>(null);
  const gestureRef = useRef<Gesture | null>(null);

  const put = useCallback((next: History) => {
    historyRef.current = next;
    setHistory(next);
  }, []);
  const putDraft = useCallback((next: DraftState | null) => {
    draftRef.current = next;
    setDraftState(next);
  }, []);

  const setTool = useCallback(
    (next: Tool) => {
      gestureRef.current = null;
      putDraft(null);
      setToolState(next);
    },
    [putDraft],
  );

  const begin = useCallback(
    (p: Point) => {
      gestureRef.current = null;
      putDraft(beginShape(tool, p, { color, strokeWidth }));
    },
    [tool, color, strokeWidth, putDraft],
  );

  const extend = useCallback(
    (p: Point) => {
      if (draftRef.current) putDraft(extendShape(draftRef.current, p));
    },
    [putDraft],
  );

  /** Confirma el gesto. `false` solo si la forma se rechazó por el tope de `MAX_SHAPES`. */
  const finish = useCallback((): boolean => {
    gestureRef.current = null;
    const draft = draftRef.current;
    if (!draft) return true;
    putDraft(null);
    const result = finishShape(historyRef.current.present, draft);
    if (result.status === "added") put(commit(historyRef.current, result.doc));
    return result.status !== "full";
  }, [put, putDraft]);

  /** Pone una etiqueta de texto en `p`. `false` si se rechazó por el tope de formas. */
  const addText = useCallback(
    (p: Point, text: string): boolean => {
      gestureRef.current = null;
      const result = addTextShape(historyRef.current.present, p, text, { color, strokeWidth });
      if (result.status === "added") put(commit(historyRef.current, result.doc));
      return result.status !== "full";
    },
    [color, strokeWidth, put],
  );

  /** Borra lo que toca `p`. Todas las llamadas de un gesto (hasta `finish()`) forman un solo paso de historial. */
  const erase = useCallback(
    (p: Point, radius: number) => {
      const continuing = gestureRef.current?.kind === "erase";
      const result = eraseStep(historyRef.current, p, radius, continuing);
      if (!result.touched) return;
      gestureRef.current = { kind: "erase", at: Date.now() };
      put(result.history);
    },
    [put],
  );

  const setFilters = useCallback(
    (filters: Filters) => {
      const current = historyRef.current;
      const { continuing, gesture } = filterGesture(
        gestureRef.current,
        current.present.filters,
        filters,
        Date.now(),
      );
      const next = filtersStep(current, filters, continuing);
      if (next === current) return;
      gestureRef.current = gesture;
      put(next);
    },
    [put],
  );

  const undo = useCallback(() => {
    gestureRef.current = null;
    putDraft(null);
    put(historyUndo(historyRef.current));
  }, [put, putDraft]);

  const redo = useCallback(() => {
    gestureRef.current = null;
    putDraft(null);
    put(historyRedo(historyRef.current));
  }, [put, putDraft]);

  /** Vuelve al documento inicial como un paso más del historial (se puede deshacer). */
  const reset = useCallback(() => {
    gestureRef.current = null;
    putDraft(null);
    if (historyRef.current.present !== initialDoc) put(commit(historyRef.current, initialDoc));
  }, [initialDoc, put, putDraft]);

  const doc = history.present;
  const dirty = useMemo(
    () => doc !== initialDoc && JSON.stringify(doc) !== JSON.stringify(initialDoc),
    [doc, initialDoc],
  );

  return {
    doc,
    tool,
    setTool,
    color,
    setColor,
    strokeWidth,
    setStrokeWidth,
    /** Forma en curso (se dibuja encima de las anotaciones) o `null`. */
    draft: draftState?.shape ?? null,
    begin,
    extend,
    finish,
    addText,
    erase,
    setFilters,
    undo,
    redo,
    canUndo: historyCanUndo(history),
    canRedo: historyCanRedo(history),
    dirty,
    reset,
  };
}

export type EditorState = ReturnType<typeof useEditorState>;
