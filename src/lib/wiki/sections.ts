import { computeMove, type MovableNode } from "@/lib/tree-move";

// Las secciones de la Wiki son las carpetas de arriba del árbol: su orden es el del árbol y quién las ve ya lo filtró la
// base. No se guarda ninguna lista aparte: una lista en los ajustes del mundo le diría a un jugador que hay algo oculto.

type SectionNode = MovableNode & { kind: string; children: SectionNode[] };

/** Las secciones y lo que quedó suelto (páginas de arriba que no están en ninguna). */
export function wikiSections<T extends { kind: string }>(tree: readonly T[]) {
  return {
    sections: tree.filter((node) => node.kind === "folder"),
    loose: tree.filter((node) => node.kind !== "folder"),
  };
}

/** Cuántas páginas tiene adentro, a cualquier profundidad (las carpetas no se cuentan). */
export function pageCount(nodes: readonly { kind: string; children: SectionNode[] }[]): number {
  return nodes.reduce(
    (total, node) => total + (node.kind === "folder" ? 0 : 1) + pageCount(node.children),
    0,
  );
}

/** La posición nueva de una sección al moverla un lugar, o null si ya está en la punta. */
export function stepPosition(
  sections: readonly MovableNode[],
  id: string,
  step: -1 | 1,
): string | null {
  const target = sections[sections.findIndex((one) => one.id === id) + step];
  if (!target || !sections.some((one) => one.id === id)) return null;
  const move = computeMove([...sections], id, target.id, step === -1 ? "before" : "after");
  return move?.position ?? null;
}
