import { HIDDEN_LABEL } from "@/lib/blocks/rich-text";
import type { Crumb } from "@/lib/links/mentions";

// Lógica pura de la búsqueda global (NAV-05): cómo se muestra cada resultado.

/** Un resultado de search_world. */
export type SearchResult = {
  kind: "page" | "block" | "property";
  pageId: string;
  blockId: string | null;
  title: string;
  icon: string | null;
  /** Lo encontrado va entre ⟦ ⟧ (lo marca la base); null en una página encontrada por título. */
  snippet: string | null;
  crumbs: Crumb[];
};

/** Un trozo del fragmento: texto normal o lo que coincidió con la búsqueda. */
export type SnippetPart = { text: string; hit: boolean };

/** Parte el fragmento por las marcas ⟦ ⟧ para resaltar lo encontrado (sin HTML). */
export function snippetParts(snippet: string): SnippetPart[] {
  const parts: SnippetPart[] = [];
  for (const [index, piece] of snippet.split(/[⟦⟧]/).entries()) {
    if (piece) parts.push({ text: piece, hit: index % 2 === 1 });
  }
  return parts;
}

/** La ruta completa de un resultado: "Mundo › Lugares › ??? › Página" (NAV-05). */
export function resultPath(worldName: string, crumbs: Crumb[], title: string): string {
  return [
    worldName,
    ...crumbs.map((crumb) => ("hidden" in crumb ? HIDDEN_LABEL : crumb.title)),
    title,
  ].join(" › ");
}
