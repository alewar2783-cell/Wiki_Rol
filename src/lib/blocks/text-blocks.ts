import type { BlockType } from "./schema";

// Bloques de texto (los que llevan un TipTap dentro) y cómo se comportan al escribir.

export const textBlockTypes: ReadonlySet<string> = new Set<BlockType>([
  "paragraph",
  "heading_1",
  "heading_2",
  "heading_3",
  "quote",
  "bulleted_item",
  "numbered_item",
  "todo_item",
  "callout",
  "toggle", // el título del desplegable se escribe como un párrafo
]);

/** A qué se puede convertir un bloque de texto desde el menú ⋮⋮ (el desplegable tiene hijos: no). */
export const turnIntoTypes: ReadonlySet<string> = new Set<BlockType>([
  "paragraph",
  "heading_1",
  "heading_2",
  "heading_3",
  "quote",
  "bulleted_item",
  "numbered_item",
  "todo_item",
  "callout",
]);

export const isTextBlock = (type: string) => textBlockTypes.has(type);

/** Atajos tipo Markdown al principio de un bloque: "# " → título, "- " → lista… */
export const markdownShortcuts: ReadonlyArray<{ prefix: string; type: BlockType }> = [
  { prefix: "###", type: "heading_3" },
  { prefix: "##", type: "heading_2" },
  { prefix: "#", type: "heading_1" },
  { prefix: "-", type: "bulleted_item" },
  { prefix: "*", type: "bulleted_item" },
  { prefix: "1.", type: "numbered_item" },
  { prefix: "[]", type: "todo_item" },
  { prefix: ">", type: "quote" },
];

/** El tipo del bloque que se crea al pulsar Enter: las listas siguen siendo listas. */
export function typeAfterEnter(type: string): BlockType {
  return type === "bulleted_item" || type === "numbered_item" || type === "todo_item"
    ? type
    : "paragraph";
}

/**
 * Clases de estilo de cada tipo de bloque de texto. El aviso y el desplegable llevan `wiki-read` solo en su línea de
 * texto: adentro pueden tener bloques que no son lectura.
 */
export const textBlockClass: Record<string, string> = {
  paragraph: "wiki-read",
  heading_1: "font-display text-wiki-accent text-3xl font-bold",
  heading_2: "font-display text-wiki-accent text-2xl font-bold",
  heading_3: "font-read text-xl font-bold",
  quote: "wiki-read border-wiki-accent border-l-4 pl-3 italic text-wiki-muted",
  bulleted_item: "wiki-read",
  numbered_item: "wiki-read",
  todo_item: "wiki-read",
  callout: "",
  toggle: "",
};

/** Aire encima de los títulos (va en la fila, para que el asa ⋮⋮ quede a la altura del texto). */
export const blockRowSpacing: Record<string, string> = {
  heading_1: "mt-4",
  heading_2: "mt-3",
  heading_3: "mt-2",
};

/** Número de cada elemento de una lista numerada (cuenta los consecutivos). */
export function listNumbers(types: readonly string[]): (number | null)[] {
  let count = 0;
  return types.map((type) => {
    if (type !== "numbered_item") {
      count = 0;
      return null;
    }
    count += 1;
    return count;
  });
}

/** Estilos de los paneles (LAY-02): todos salen del tema (W-09). */
export const panelVariantClass: Record<string, string> = {
  normal: "border-wiki-border bg-wiki-panel",
  highlight: "border-wiki-accent bg-wiki-panel",
  danger: "border-wiki-danger bg-wiki-panel",
  note: "border-wiki-border border-dashed",
};

/** Estilos de los avisos destacados (callout). */
export const calloutVariantClass: Record<string, string> = {
  info: "border-wiki-link",
  warning: "border-wiki-warning",
  danger: "border-wiki-danger",
  success: "border-wiki-success",
};

export const panelVariants = ["normal", "highlight", "danger", "note"] as const;
export const calloutVariants = ["info", "warning", "danger", "success"] as const;
