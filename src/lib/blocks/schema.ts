import { z } from "zod";
import { MAX_FORMULA_LENGTH } from "@/engines/formula/parse";

// Tipos de bloque y lo que guarda cada uno en `content` (DATA_MODEL §4).
// Todo JSON que va a `blocks.content` / `props` se valida aquí antes de llegar a la base (CODESTYLE).

/** Documento de TipTap (texto enriquecido). Se valida su forma básica; TipTap valida el resto. */
const richText = z.object({ type: z.literal("doc"), content: z.array(z.unknown()).optional() });

const textContent = z.object({ rich: richText.optional() });

/** Clave de una variable de ficha (@fuerza): como la deja variableKey; vacía = sin variable. */
const variableKeySchema = z.string().regex(/^[a-z0-9_]{0,40}$/);
const sheetLabel = z.string().max(100).optional();
const sheetNumber = z.number().finite();

/** Colores de una barra de progreso (SHEET-02). */
export const progressColors = ["red", "green", "blue", "yellow", "purple"] as const;

export const blockContentSchemas = {
  paragraph: textContent,
  heading_1: textContent,
  heading_2: textContent,
  heading_3: textContent,
  quote: textContent,
  bulleted_item: textContent,
  numbered_item: textContent,
  todo_item: textContent.extend({ checked: z.boolean().optional() }),
  divider: z.object({}),
  callout: textContent.extend({
    icon: z.string().max(16).optional(),
    variant: z.enum(["info", "warning", "danger", "success"]).optional(),
  }),
  code: z.object({ code: z.string().max(20_000), language: z.string().max(32).optional() }),
  // Tabla simple (celdas de texto plano); las bases de datos son colecciones
  table: z.object({
    header: z.boolean().optional(),
    rows: z
      .array(z.array(z.string().max(2000)).min(1).max(12))
      .min(1)
      .max(50)
      .optional(),
  }),
  columns: z.object({ widths: z.array(z.number().positive()).min(2).max(4).optional() }),
  column: z.object({}),
  panel: z.object({
    title: z.string().max(200).optional(),
    variant: z.enum(["normal", "highlight", "danger", "note"]).optional(),
  }),
  toggle: textContent,
  image: z.object({
    asset_id: z.uuid().optional(),
    caption: z.string().max(500).optional(),
  }),
  // F8a (AUD-01): un audio con título, portada opcional y bucle
  audio: z.object({
    asset_id: z.uuid().optional(),
    title: z.string().max(200).optional(),
    cover_asset_id: z.uuid().optional(),
    loop: z.boolean().optional(),
  }),
  // F8b (MAP-01): un mapa del mundo, dibujado en solo lectura
  map_embed: z.object({
    map_id: z.uuid().optional(),
  }),
  // Mazmorras: una mazmorra del mundo (solo GM), su primer piso dibujado en solo lectura
  dungeon_embed: z.object({
    dungeon_id: z.uuid().optional(),
  }),
  // ED-09: una tabla o galería de una colección (y con qué vista guardada empieza)
  collection_view: z.object({
    collection_id: z.uuid().optional(),
    view_id: z.uuid().optional(),
  }),
  // F5.2: bloques de ficha (ED-07, SHEET-02). Su valor es una variable de la página (SHEET-03)
  counter: z.object({
    key: variableKeySchema.optional(),
    label: sheetLabel,
    value: sheetNumber.optional(),
    min: sheetNumber.nullable().optional(),
    max: sheetNumber.nullable().optional(),
    step: sheetNumber.positive().optional(),
  }),
  progress: z.object({
    key: variableKeySchema.optional(),
    label: sheetLabel,
    value: sheetNumber.optional(),
    max: sheetNumber.optional(),
    /** Si está, el máximo se calcula (p. ej. "10 + @constitucion"). */
    max_formula: z.string().max(MAX_FORMULA_LENGTH).optional(),
    color: z.enum(progressColors).optional(),
  }),
  status_list: z.object({
    items: z
      .array(z.object({ key: variableKeySchema, label: z.string().max(60), on: z.boolean() }))
      .max(30)
      .optional(),
  }),
  formula: z.object({
    key: variableKeySchema.optional(),
    label: sheetLabel,
    expression: z.string().max(MAX_FORMULA_LENGTH).optional(),
  }),
} as const;

export type BlockType = keyof typeof blockContentSchemas;
export const blockTypes = Object.keys(blockContentSchemas) as BlockType[];

/** Tipos que pueden tener bloques dentro (LAY-*, listas con sub-elementos). */
export const containerTypes: ReadonlySet<BlockType> = new Set([
  "bulleted_item",
  "numbered_item",
  "todo_item",
  "callout",
  "columns",
  "column",
  "panel",
  "toggle",
]);

const id = z.uuid();
const position = z.string().min(1).max(64);
const props = z.record(z.string(), z.unknown());

/** Una operación del editor (ADR-003). El contenido se valida según el tipo del bloque. */
export const blockOpSchema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("insert"),
    id,
    parent_id: id.nullable().optional(),
    type: z.enum(blockTypes as [BlockType, ...BlockType[]]),
    content: z.record(z.string(), z.unknown()).default({}),
    props: props.optional(),
    position,
  }),
  z.object({
    op: z.literal("update"),
    id,
    type: z.enum(blockTypes as [BlockType, ...BlockType[]]).optional(),
    content: z.record(z.string(), z.unknown()).optional(),
    props: props.optional(),
  }),
  // Deshacer (F2.3): vuelve a poner un bloque como estaba en la foto (o lo crea)
  z.object({
    op: z.literal("restore"),
    id,
    parent_id: id.nullable().optional(),
    type: z.enum(blockTypes as [BlockType, ...BlockType[]]),
    content: z.record(z.string(), z.unknown()).default({}),
    props: props.optional(),
    position,
  }),
  z.object({ op: z.literal("move"), id, parent_id: id.nullable(), position }),
  z.object({ op: z.literal("delete"), id }),
  z.object({
    op: z.literal("setVisibility"),
    id,
    // "private" solo existe en el diario (F6.2): la base lo rechaza en cualquier otra página
    visibility: z.enum(["gm", "all", "custom", "private"]),
    visible_to: z.array(id).max(50),
  }),
]);

export type BlockOp = z.infer<typeof blockOpSchema>;

/**
 * Valida una tanda de operaciones: forma de cada una y, si traen tipo y contenido,
 * que el contenido corresponda a ese tipo. Devuelve las operaciones limpias o un error.
 */
export function parseBlockOps(
  input: unknown,
): { ok: true; ops: BlockOp[] } | { ok: false; error: string } {
  const parsed = z.array(blockOpSchema).min(1).max(500).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "invalid" };

  for (const op of parsed.data) {
    if (
      (op.op === "insert" || op.op === "restore" || op.op === "update") &&
      op.type &&
      op.content
    ) {
      const content = blockContentSchemas[op.type].safeParse(op.content);
      if (!content.success) {
        return { ok: false, error: `${op.type}: ${content.error.issues[0]?.message ?? "invalid"}` };
      }
    }
  }
  return { ok: true, ops: parsed.data };
}
