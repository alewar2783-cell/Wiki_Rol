// Los diarios viven en una carpeta del árbol («Diarios»). Para mostrarlos en Personajes y no en la Wiki, se saca esa
// carpeta del árbol y se devuelven sus entradas aparte. Sin React ni servidor.

type Node<T> = T & { id: string; children: Node<T>[] };

/** Saca del árbol la carpeta `folderId` (con todo lo que tiene adentro): devuelve el árbol sin ella y sus hijos. */
export function extractFolder<T extends { id: string; children: T[] }>(
  tree: T[],
  folderId: string | null,
): { tree: T[]; entries: T[] } {
  if (!folderId) return { tree, entries: [] };
  let entries: T[] = [];
  const walk = (nodes: T[]): T[] =>
    nodes.flatMap((node) => {
      if (node.id === folderId) {
        entries = node.children;
        return [];
      }
      return [{ ...node, children: walk(node.children) }];
    });
  const pruned = walk(tree as Node<T>[]);
  return { tree: entries.length || pruned.length !== tree.length ? pruned : tree, entries };
}
