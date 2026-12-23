import type { JSONContent } from "@tiptap/core";
import { HIDDEN_LABEL } from "@/lib/hidden-label";

// Leer el texto de un bloque sin cargar TipTap: lo usan pantallas que no editan (T8). De TipTap acá solo entran tipos.

/** Datos de una mención tal como llegan del servidor (get_page_blocks, F3.1). */
export type MentionAttrs = {
  page_id: string | null;
  /** Título e ícono actuales: los pone el servidor al leer; nunca se guardan. */
  title: string | null;
  icon: string | null;
  /** Quien lee no ve la página: llega sin id ni título y se muestra "???" (NAV-08). */
  hidden: boolean | null;
  /**
   * Con "???": una firma opaca que solo el servidor sabe traducir a su página (F6.2). Así el
   * "???" sigue ahí al guardar el bloque, sin que el navegador sepa nunca qué página es.
   */
  ref: string | null;
  /** Solo el GM: la página está en la papelera. */
  trashed: boolean | null;
  /** Si apunta a un bloque concreto (NAV-09): su id y su texto actual ("Trasfondo"). */
  block_id: string | null;
  block_label: string | null;
  /** El texto con que se lee el enlace en vez del título: [[Mímicos|Mímico]]. */
  alias: string | null;
};

/** Datos de un botón de tirada (DICE-03). */
export type DiceButtonAttrs = { label: string; formula: string };

export const emptyDoc: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

/** El documento de un bloque de texto, o uno vacío si no tiene (o no es válido). */
export function docOf(content: Record<string, unknown>): JSONContent {
  const rich = content.rich as JSONContent | undefined;
  return rich?.type === "doc" ? rich : emptyDoc;
}

/** Texto plano de un documento (para saber si un bloque está vacío). Una mención cuenta como texto. */
export function plainText(doc: JSONContent): string {
  if (typeof doc.text === "string") return doc.text;
  if (doc.type === "dice_button") {
    const attrs = (doc.attrs ?? {}) as Partial<DiceButtonAttrs>;
    return `[${attrs.label ?? ""}: ${attrs.formula ?? ""}]`;
  }
  if (doc.type === "mention") {
    const attrs = (doc.attrs ?? {}) as Partial<MentionAttrs>;
    if (attrs.hidden) return HIDDEN_LABEL;
    if (attrs.alias) return attrs.alias;
    return `@${attrs.title ?? "…"}${attrs.block_label ? ` › ${attrs.block_label}` : ""}`;
  }
  return (doc.content ?? []).map(plainText).join("");
}
