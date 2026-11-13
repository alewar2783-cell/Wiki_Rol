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
/**
 * Tope de bytes de las anotaciones tal como las guarda la base (`octet_length(annotations::text) < 262144`).
 * Se deja ~9 % de margen sobre el CHECK de `image_edits` para absorber diferencias menores de formato numérico.
 * Ojo: el texto de `jsonb` es MÁS largo que `JSON.stringify` (lleva un espacio tras cada `,` y `:`, hasta +50 % en
 * un trazo de números cortos) y los acentos pesan 2 bytes: por eso se mide con `jsonbTextBytes`, no con `.length`.
 * Sin este tope el archivo se sube y el INSERT falla con 23514, dejando un archivo huérfano.
 */
export const MAX_ANNOTATION_BYTES = 240_000;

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
  pixelate: z
    .number()
    .finite()
    .refine((v) => v === 0 || (Number.isInteger(v) && v >= 2 && v <= 40), "0 o 2…40"),
  // 0 = apagado; si no, niveles 2…32
  posterize: z
    .number()
    .finite()
    .refine((v) => v === 0 || (Number.isInteger(v) && v >= 2 && v <= 32), "0 o 2…32"),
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

/** Redondea a 1 decimal (0,1 px es invisible y recorta mucho el peso de un trazo a mano alzada). */
const round1 = (v: number) => Math.round(v * 10) / 10;
const clamp = (v: number, max: number) => round1(Math.min(Math.max(v, 0), max));

/** Recorta cada coordenada de una forma a `[0,width]×[0,height]` y redondea coordenadas y medidas a 1 decimal. */
function clipShape(shape: Shape, width: number, height: number): Shape {
  switch (shape.type) {
    case "pencil":
      return {
        ...shape,
        strokeWidth: round1(shape.strokeWidth),
        points: shape.points.map((v, i) => clamp(v, i % 2 === 0 ? width : height)),
      };
    case "line":
    case "arrow": {
      const [x1, y1, x2, y2] = shape.points;
      return {
        ...shape,
        strokeWidth: round1(shape.strokeWidth),
        points: [clamp(x1, width), clamp(y1, height), clamp(x2, width), clamp(y2, height)],
      };
    }
    case "rect": {
      // El origen y la esquina opuesta quedan dentro; el ancho/alto se recalculan desde las esquinas ya redondeadas
      // (así x + width nunca se pasa de la imagen por culpa del redondeo).
      const x = clamp(shape.x, width);
      const y = clamp(shape.y, height);
      return {
        ...shape,
        strokeWidth: round1(shape.strokeWidth),
        x,
        y,
        width: round1(clamp(shape.x + shape.width, width) - x),
        height: round1(clamp(shape.y + shape.height, height) - y),
      };
    }
    case "ellipse":
      return {
        ...shape,
        strokeWidth: round1(shape.strokeWidth),
        x: clamp(shape.x, width),
        y: clamp(shape.y, height),
        radiusX: round1(shape.radiusX),
        radiusY: round1(shape.radiusY),
      };
    case "text":
      return {
        ...shape,
        x: clamp(shape.x, width),
        y: clamp(shape.y, height),
        fontSize: round1(shape.fontSize),
      };
  }
}

/** El texto que Postgres da a un `jsonb` (`::text`): igual que JSON, pero con un espacio tras cada `,` y `:`. */
function jsonbText(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(jsonbText).join(", ")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).map(
      ([k, v]) => `${JSON.stringify(k)}: ${jsonbText(v)}`,
    );
    return `{${entries.join(", ")}}`;
  }
  return JSON.stringify(value);
}

/** Bytes (UTF-8) que ocuparía `value` como `jsonb::text`: lo que mide el CHECK de la base. */
export function jsonbTextBytes(value: unknown): number {
  return new TextEncoder().encode(jsonbText(value)).length;
}

/** Por qué falla `parseDoc`: demasiado grande para guardarlo, o mal formado (campo aditivo: quien no lo mira sigue valiendo). */
export type ParseDocFailure = { ok: false; reason?: "too_large" | "invalid" };

/**
 * Valida un documento del editor (anotaciones + filtros), recorta las coordenadas a la imagen y las redondea a 1 decimal.
 * No lanza: devuelve `{ ok: false, reason }` ante cualquier forma mal formada (`invalid`) o si las anotaciones
 * no caben en la base (`too_large`, medido sobre el documento ya redondeado).
 */
export function parseDoc(
  input: unknown,
  size: { width: number; height: number },
): { ok: true; doc: EditorDoc } | ParseDocFailure {
  const parsed = editorDocSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const { annotations, filters } = parsed.data;
  const clipped = annotations.map((s) => clipShape(s, size.width, size.height));
  if (jsonbTextBytes(clipped) > MAX_ANNOTATION_BYTES) return { ok: false, reason: "too_large" };
  return { ok: true, doc: { annotations: clipped, filters } };
}
