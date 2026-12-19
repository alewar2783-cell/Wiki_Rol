import type { EdgeChanges, NodeMove, SurfaceEdge, SurfaceNode } from "./types";

/** Un cambio hecho en la superficie, con lo necesario para volver atrás. */
export type SurfaceOp =
  | { type: "move"; before: NodeMove[]; after: NodeMove[] }
  | { type: "add"; nodes: SurfaceNode[]; edges: SurfaceEdge[] }
  | { type: "remove"; nodes: SurfaceNode[]; edges: SurfaceEdge[] }
  | { type: "edit"; id: string; before: EdgeChanges; after: EdgeChanges };

export type History = { past: SurfaceOp[]; future: SurfaceOp[] };

export const HISTORY_LIMIT = 100;
export const emptyHistory: History = { past: [], future: [] };

export function invert(op: SurfaceOp): SurfaceOp {
  switch (op.type) {
    case "move":
      return { type: "move", before: op.after, after: op.before };
    case "edit":
      return { type: "edit", id: op.id, before: op.after, after: op.before };
    case "add":
      return { ...op, type: "remove" };
    case "remove":
      return { ...op, type: "add" };
  }
}

export const record = (h: History, op: SurfaceOp): History => ({
  past: [...h.past, op].slice(-HISTORY_LIMIT),
  future: [],
});

/** Devuelve el cambio que hay que aplicar para deshacer, o null si no queda nada. */
export function undo(h: History): { history: History; apply: SurfaceOp } | null {
  const op = h.past.at(-1);
  if (!op) return null;
  return { apply: invert(op), history: { past: h.past.slice(0, -1), future: [...h.future, op] } };
}

export function redo(h: History): { history: History; apply: SurfaceOp } | null {
  const op = h.future.at(-1);
  if (!op) return null;
  return { apply: op, history: { past: [...h.past, op], future: h.future.slice(0, -1) } };
}
