import { z } from "zod";

// F9a (editor de imágenes): forma de las anotaciones y de los filtros, y sus topes.
// Todo lo que llega del cliente (y lo que se lee de `image_edits`) pasa por `parseDoc` antes de usarse.

/** Lado máximo (ancho y alto) de una imagen que el editor acepta abrir. */
export const MAX_EDIT_SIDE = 4096;
/** Máximo de formas por imagen. */
export const MAX_SHAPES = 400;
/** Máximo de números (pares x,y) de un trazo a mano alzada. */
export const MAX_PENCIL_NUMBERS = 2000;
/** Máximo de caracteres de una etiqueta de texto. */
export const MAX_TEXT = 200;
/** Grosor máximo de trazo. */
export const MAX_STROKE = 40;

/** Color `#rrggbb` en minúsculas. */
const colorSchema = z.string().regex(/^#[0-9a-f]{6}$/);
/** Coordenada o medida: número finito (sin NaN ni infinitos). */
const num = z.number().finite();
const strokeWidth = z.number().finite().min(1).max(MAX_STROKE);
const radius = z.number().finite().min(0).max(MAX_EDIT_SIDE);
const id = z.uuid();

const pencilSchema = z.object({
  id,
  type: z.literal("pencil"),
  color: colorSchema,
  strokeWidth,
  // Pares x,y consecutivos: al menos un punto y siempre un número par.
  points: z
    .array(num)
    .min(2)
    .max(MAX_PENCIL_NUMBERS)
    .refine((p) => p.length % 2 === 0, "los puntos van en pares x,y"),
});

const segmentPoints = z.tuple([num, num, num, num]);

const lineSchema = z.object({
  id,
  type: z.literal("line"),
  color: colorSchema,
  strokeWidth,
  points: segmentPoints,
});

const arrowSchema = z.object({
  id,
  type: z.literal("arrow"),
  color: colorSchema,
  strokeWidth,
  points: segmentPoints,
});

const rectSchema = z.object({
  id,
  type: z.literal("rect"),
  color: colorSchema,
  strokeWidth,
  x: num,
  y: num,
  width: num,
  height: num,
});

const ellipseSchema = z.object({
  id,
  type: z.literal("ellipse"),
  color: colorSchema,
  strokeWidth,
  x: num,
  y: num,
  radiusX: radius,
  radiusY: radius,
});

const textSchema = z.object({
  id,
  type: z.literal("text"),
  color: colorSchema,
  x: num,
  y: num,
  text: z.string().max(MAX_TEXT),
  fontSize: z.number().finite().min(8).max(200),
});

export const shapeSchema = z.discriminatedUnion("type", [
  pencilSchema,
  lineSchema,
  arrowSchema,
  rectSchema,
  ellipseSchema,
  textSchema,
]);

export const filtersSchema = z.object({
  brightness: z.number().finite().min(-1).max(1),
  contrast: z.number().finite().min(-100).max(100),
  saturation: z.number().finite().min(-1).max(1),
  hue: z.number().finite().min(-180).max(180),
  sepia: z.boolean(),
  grayscale: z.boolean(),
  // 0 = apagado; si no, tamaño de bloque 2…40
  pixelate: z.number().finite().refine((v) => v === 0 || (Number.isInteger(v) && v >= 2 && v <= 40), "0 o 2…40"),
  // 0 = apagado; si no, niveles 2…32
  posterize: z.number().finite().refine((v) => v === 0 || (Number.isInteger(v) && v >= 2 && v <= 32), "0 o 2…32"),
  tint: z.object({ color: colorSchema, amount: z.number().finite().min(0).max(1) }).nullable(),
});

export const editorDocSchema = z.object({
  annotations: z.array(shapeSchema).max(MAX_SHAPES),
  filters: filtersSchema,
});

export type Shape = z.infer<typeof shapeSchema>;
export type Filters = z.infer<typeof filtersSchema>;
export type EditorDoc = { annotations: Shape[]; filters: Filters };

/** Todo apagado: la imagen queda como está. */
export const DEFAULT_FILTERS: Filters = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  hue: 0,
  sepia: false,
  grayscale: false,
  pixelate: 0,
  posterize: 0,
  tint: null,
};

const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);

/** Recorta cada coordenada de una forma a `[0,width]×[0,height]`. */
function clipShape(shape: Shape, width: number, height: number): Shape {
  switch (shape.type) {
    case "pencil":
      return { ...shape, points: shape.points.map((v, i) => clamp(v, i % 2 === 0 ? width : height)) };
    case "line":
    case "arrow": {
      const [x1, y1, x2, y2] = shape.points;
      return { ...shape, points: [clamp(x1, width), clamp(y1, height), clamp(x2, width), clamp(y2, height)] };
    }
    case "rect": {
      // El origen y la esquina opuesta quedan dentro; el ancho/alto se recalculan.
      const x = clamp(shape.x, width);
      const y = clamp(shape.y, height);
      return {
        ...shape,
        x,
        y,
        width: clamp(shape.x + shape.width, width) - x,
        height: clamp(shape.y + shape.height, height) - y,
      };
    }
    case "ellipse":
    case "text":
      return { ...shape, x: clamp(shape.x, width), y: clamp(shape.y, height) };
  }
}

/**
 * Valida un documento del editor (anotaciones + filtros) y recorta las coordenadas a la imagen.
 * No lanza: devuelve `{ ok: false }` ante cualquier forma mal formada.
 */
export function parseDoc(
  input: unknown,
  size: { width: number; height: number },
): { ok: true; doc: EditorDoc } | { ok: false } {
  const parsed = editorDocSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const { annotations, filters } = parsed.data;
  return {
    ok: true,
    doc: { annotations: annotations.map((s) => clipShape(s, size.width, size.height)), filters },
  };
}
