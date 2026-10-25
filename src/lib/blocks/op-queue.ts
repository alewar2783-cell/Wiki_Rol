import type { BlockOp } from "./schema";

// Cola de operaciones pendientes del editor (ADR-003). Mientras escribes se van juntando y, al
// guardar, viaja una tanda compacta: diez cambios seguidos al mismo bloque = una sola operación.

type Mergeable = Extract<BlockOp, { op: "insert" | "restore" | "update" }>;

/** Añade una operación a la cola, fusionándola con las anteriores del mismo bloque si se puede. */
export function queueOp(queue: readonly BlockOp[], op: BlockOp): BlockOp[] {
  const next = [...queue];

  if (op.op === "delete") {
    const wasInserted = next.some((item) => item.op === "insert" && item.id === op.id);
    const rest = next.filter((item) => item.id !== op.id);
    // Si nunca llegó a la base, basta con olvidarlo (un "restore" sí puede existir allí: se borra)
    return wasInserted ? rest : [...rest, op];
  }

  const lastIndex = next.findLastIndex((item) => item.id === op.id);
  const last = lastIndex >= 0 ? next[lastIndex] : undefined;

  if (
    op.op === "update" &&
    last &&
    (last.op === "insert" || last.op === "restore" || last.op === "update")
  ) {
    next[lastIndex] = mergeUpdate(last, op);
    return next;
  }

  if (op.op === "move" && (last?.op === "insert" || last?.op === "restore")) {
    next[lastIndex] = { ...last, parent_id: op.parent_id, position: op.position };
    return next;
  }

  next.push(op);
  return next;
}

function mergeUpdate(base: Mergeable, update: Extract<BlockOp, { op: "update" }>): Mergeable {
  return {
    ...base,
    ...(update.type ? { type: update.type } : {}),
    ...(update.content ? { content: update.content } : {}),
    ...(update.props ? { props: update.props } : {}),
  } as Mergeable;
}
