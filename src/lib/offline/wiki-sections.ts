// Qué partes de la wiki se pueden guardar (T6e). No son las secciones de la portada (`wikiSections`, solo carpetas): acá también
// lo es una página de arriba con subpáginas, y las sueltas van juntas. Sale del árbol que la persona ya ve: una página visible
// dentro de algo oculto llega como una más de arriba, sin decir qué tiene encima.

type Node<T> = { id: string; kind: string; title: string; children: T[] };
export type OfflineSection = {
  id: string;
  /** Null: las páginas sueltas de arriba, que no tienen un título propio. */
  title: string | null;
  /** Sus páginas, ella incluida si es una. */
  pages: string[];
};

const LOOSE = "sueltas-";
const WHOLE = "toda-";
/** Los ids de lo que no es una página ni una carpeta: uno por mundo, porque se guardan juntos en el dispositivo. */
export const looseId = (worldId: string) => `${LOOSE}${worldId}`;
export const wholeId = (worldId: string) => `${WHOLE}${worldId}`;
export const isWhole = (id: string) => id.startsWith(WHOLE);
/** El id de adentro, para comprobar que sea uno de verdad. */
export const bareId = (id: string) => id.replace(/^(sueltas|toda)-/, "");

const pagesIn = <T extends Node<T>>(nodes: readonly T[]): string[] =>
  nodes.flatMap((node) => [...(node.kind === "page" ? [node.id] : []), ...pagesIn(node.children)]);

/** Reparte toda la wiki, sin repetir ninguna página. Una sección sin páginas no se ofrece. */
export function offlineSections<T extends Node<T>>(
  tree: readonly T[],
  worldId: string,
): OfflineSection[] {
  const sections: OfflineSection[] = [];
  const loose: string[] = [];
  for (const node of tree) {
    const pages = pagesIn([node]);
    if (node.kind === "page" && pages.length === 1) loose.push(node.id);
    else if (pages.length > 0) sections.push({ id: node.id, title: node.title, pages });
  }
  return loose.length > 0
    ? [...sections, { id: looseId(worldId), title: null, pages: loose }]
    : sections;
}
