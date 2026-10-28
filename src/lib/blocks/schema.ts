import { z } from "zod";

// Tipos de bloque y lo que guarda cada uno en `content` (DATA_MODEL §4).
// Todo JSON que va a `blocks.content` / `props` se valida aquí antes de llegar a la base (CODESTYLE).

/** Documento de TipTap (texto enriquecido). Se valida su forma básica; TipTap valida el resto. */
const richText = z.object({ type: z.literal("doc"), content: z.array(z.unknown()).optional() });

const textContent = z.object({ rich: richText.optional() });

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
  // ED-09: una tabla o galería de una colección (y con qué vista guardada empieza)
  collection_view: z.object({
    collection_id: z.uuid().optional(),
    view_id: z.uuid().optional(),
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
    visibility: z.enum(["gm", "all", "custom"]),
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
