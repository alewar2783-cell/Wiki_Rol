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

/**
 * Saca del árbol los nodos cuyo id está en `ids` (cada uno con todo lo que cuelga de él): árbol sin ellos y lo sacado.
 * Una carpeta que se queda vacía por eso también se va (`isFolder`), para no dejar «Fichas» vacía en la Wiki.
 */
export function extractNodes<T extends { id: string; children: T[] }>(
  tree: T[],
  ids: ReadonlySet<string>,
  isFolder: (node: T) => boolean = () => false,
): { tree: T[]; removed: T[] } {
  if (ids.size === 0) return { tree, removed: [] };
  const removed: T[] = [];
  const walk = (nodes: T[]): T[] =>
    nodes.flatMap((node) => {
      if (ids.has(node.id)) {
        removed.push(node);
        return [];
      }
      const children = walk(node.children);
      if (children.length === 0 && node.children.length > 0 && isFolder(node)) return [];
      return [{ ...node, children }];
    });
  return { tree: walk(tree), removed };
}
