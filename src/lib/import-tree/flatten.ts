import type { PageDraft } from "@/lib/notion-import/types";

/**
 * Ordena el árbol de lo que se va a traer, sin tocar el texto de ninguna página (lo usan Obsidian y Notion):
 * - una carpeta sin texto que tiene una sola cosa adentro no se crea: lo de adentro sube un nivel;
 * - si todo cuelga de una única carpeta (la raíz repetida), sus hijos pasan a ser lo de más arriba.
 * Se repite hasta que no quede nada que aplanar. `keep` marca las carpetas que no se tocan.
 */
export function flattenFolders(
  pages: PageDraft[],
  options: { keep?: (page: PageDraft) => boolean } = {},
): { pages: PageDraft[]; removed: Set<string> } {
  const keep = options.keep ?? (() => false);
  const removed = new Set<string>();
  let list = pages.map((page) => ({ ...page }));
  const emptyFolder = (page: PageDraft) =>
    page.kind === "folder" && page.blocks.length === 0 && !keep(page);

  for (;;) {
    const childrenOf = new Map<string | null, PageDraft[]>();
    for (const page of list) {
      const key = page.parentKey ?? null;
      childrenOf.set(key, [...(childrenOf.get(key) ?? []), page]);
    }
    // Una carpeta vacía con un solo hijo, o la única carpeta de la raíz
    const roots = childrenOf.get(null) ?? [];
    const target =
      list.find((page) => emptyFolder(page) && (childrenOf.get(page.key)?.length ?? 0) === 1) ??
      (roots.length === 1 && emptyFolder(roots[0]!) ? roots[0] : undefined);
    if (!target) break;
    list = list
      .filter((page) => page.key !== target.key)
      .map((page) =>
        page.parentKey === target.key ? { ...page, parentKey: target.parentKey } : page,
      );
    removed.add(target.key);
  }
  return { pages: list.map((page, order) => ({ ...page, order })), removed };
}
