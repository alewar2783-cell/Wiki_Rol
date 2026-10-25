import type { JSONContent } from "@tiptap/core";
import Document from "@tiptap/extension-document";
import StarterKit from "@tiptap/starter-kit";

// Texto enriquecido DENTRO de un bloque (ADR-001): un único párrafo con marcas inline
// (negrita, cursiva, subrayado, tachado, código, enlace) y saltos de línea con Shift+Enter.
// Títulos, listas, citas y código son TIPOS DE BLOQUE, no nodos de TipTap.
// La misma configuración se usa en el editor del GM y en la vista estática del jugador.

const SingleParagraphDocument = Document.extend({ content: "paragraph" });

export const richTextExtensions = [
  SingleParagraphDocument,
  StarterKit.configure({
    document: false,
    blockquote: false,
    bulletList: false,
    orderedList: false,
    listItem: false,
    listKeymap: false,
    codeBlock: false,
    heading: false,
    horizontalRule: false,
    dropcursor: false,
    gapcursor: false,
    trailingNode: false,
    undoRedo: false, // el historial es de la página entera (F2.3, src/lib/blocks/history.ts)
    link: { openOnClick: false, autolink: true, protocols: ["http", "https"] },
  }),
];

export const emptyDoc: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

/** El documento de un bloque de texto, o uno vacío si no tiene (o no es válido). */
export function docOf(content: Record<string, unknown>): JSONContent {
  const rich = content.rich as JSONContent | undefined;
  return rich?.type === "doc" ? rich : emptyDoc;
}

/** Texto plano de un documento (para saber si un bloque está vacío). */
export function plainText(doc: JSONContent): string {
  if (typeof doc.text === "string") return doc.text;
  return (doc.content ?? []).map(plainText).join("");
}
