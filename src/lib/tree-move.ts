import { generateKeyBetween } from "fractional-indexing";

/** Lo mínimo que hace falta de un nodo del árbol para calcular un movimiento. */
export type MovableNode = { id: string; position: string; children: MovableNode[] };

/** Dónde se suelta: encima del nodo, dentro de él (al final) o debajo. */
export type DropZone = "before" | "inside" | "after";

export type Move = { parentId: string | null; position: string };

/** Zona según la altura del puntero dentro de la fila: cuarto de arriba, centro o cuarto de abajo. */
export function zoneAt(offsetY: number, height: number): DropZone {
  const ratio = height > 0 ? offsetY / height : 0.5;
  if (ratio < 0.25) return "before";
  if (ratio > 0.75) return "after";
  return "inside";
}

function find(nodes: MovableNode[], id: string): MovableNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node;
    const found = find(node.children, id);
    if (found) return found;
  }
  return undefined;
}

function contains(node: MovableNode, id: string): boolean {
  return node.id === id || node.children.some((child) => contains(child, id));
}

/** La lista de hermanos en la que está un nodo y el id de su padre (null = raíz). */
function siblingsOf(
  nodes: MovableNode[],
  id: string,
  parentId: string | null = null,
): { list: MovableNode[]; parentId: string | null } | undefined {
  if (nodes.some((node) => node.id === id)) return { list: nodes, parentId };
  for (const node of nodes) {
    const found = siblingsOf(node.children, id, node.id);
    if (found) return found;
  }
  return undefined;
}

/**
 * Calcula el nuevo padre y la posición al soltar `dragId` sobre `targetId` (TREE-04).
 * Devuelve null si el movimiento no tiene sentido (sobre sí misma o dentro de su propia rama).
 * Lanza un error si las posiciones de los hermanos están desordenadas.
 */
export function computeMove(
  roots: MovableNode[],
  dragId: string,
  targetId: string,
  zone: DropZone,
): Move | null {
  const dragged = find(roots, dragId);
  const target = find(roots, targetId);
  if (!dragged || !target || contains(dragged, targetId)) return null;

  if (zone === "inside") {
    const last = target.children.filter((child) => child.id !== dragId).at(-1);
    return { parentId: target.id, position: generateKeyBetween(last?.position ?? null, null) };
  }

  const place = siblingsOf(roots, targetId);
  if (!place) return null;
  const siblings = place.list.filter((node) => node.id !== dragId);
  const index = siblings.findIndex((node) => node.id === targetId);
  const prev = zone === "before" ? siblings[index - 1] : siblings[index];
  const next = zone === "before" ? siblings[index] : siblings[index + 1];
  return {
    parentId: place.parentId,
    position: generateKeyBetween(prev?.position ?? null, next?.position ?? null),
  };
}

type TargetNode = { id: string; title: string; children: TargetNode[] };

/** Destinos de «Mover a…»: todo el árbol menos la propia página y su rama, con sangría según la profundidad. */
export function moveTargets(
  nodes: readonly TargetNode[],
  skipId: string,
  depth = 0,
): { id: string; label: string }[] {
  return nodes
    .filter((node) => node.id !== skipId)
    .flatMap((node) => [
      { id: node.id, label: `${"— ".repeat(depth)}${node.title}` },
      ...moveTargets(node.children, skipId, depth + 1),
    ]);
}
