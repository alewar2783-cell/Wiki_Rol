import { z } from "zod";
import { MANUAL_COLORS, type GraphData, type GraphEdge, type ManualColor } from "./types";

// La forma que devuelve la función `get_graph` (snake_case). Se comprueba antes de usarla: si la base
// cambia o responde otra cosa, el visor muestra un error en vez de romperse.

const rawNode = z.object({
  id: z.string(),
  title: z.string(),
  icon: z.string().nullable(),
  kind: z.enum(["page", "folder"]),
  collection_id: z.string().nullable(),
  degree: z.number().int().min(0),
});

const rawEdge = z.object({
  id: z.string(),
  kind: z.enum(["mention", "relation", "manual"]),
  source: z.string(),
  target: z.string(),
  label: z.string().nullable(),
  color: z.string().nullish(),
  directed: z.boolean().nullish(),
  manage: z
    .object({
      linkId: z.number().int(),
      visibility: z.enum(["gm", "all", "custom"]),
      visibleTo: z.array(z.string()).nullish(),
    })
    .nullish(),
});

const isManualColor = (value: unknown): value is ManualColor =>
  (MANUAL_COLORS as readonly unknown[]).includes(value);

const rawCollection = z.object({
  id: z.string(),
  name: z.string(),
  count: z.number().int().min(0),
});

const rawGraph = z.object({
  nodes: z.array(rawNode),
  edges: z.array(rawEdge),
  collections: z.array(rawCollection),
  truncated: z.boolean(),
  trimmed: z.boolean(),
  total_nodes: z.number().int().min(0),
  // Puede faltar (centro oculto o inexistente); cada posición se revisa a mano
  positions: z.array(z.unknown()).nullish(),
});

function parsePositions(raw: unknown[] | null | undefined): GraphData["positions"] {
  const positions: GraphData["positions"] = {};
  for (const item of raw ?? []) {
    if (typeof item !== "object" || item === null) continue;
    const { id, x, y } = item as Record<string, unknown>;
    if (typeof id !== "string" || typeof x !== "number" || typeof y !== "number") continue;
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    positions[id] = { x, y };
  }
  return positions;
}

/** Pasa lo que devuelve la RPC a `GraphData`; `null` si no tiene esa forma. */
export function parseGraphData(raw: unknown): GraphData | null {
  const parsed = rawGraph.safeParse(raw);
  if (!parsed.success) return null;
  const { nodes, edges, collections, truncated, trimmed, total_nodes, positions } = parsed.data;
  return {
    nodes: nodes.map((n) => ({
      id: n.id,
      title: n.title,
      icon: n.icon,
      kind: n.kind,
      collectionId: n.collection_id,
      degree: n.degree,
    })),
    edges: edges.map((e): GraphEdge => ({
      id: e.id,
      kind: e.kind,
      source: e.source,
      target: e.target,
      label: e.label,
      // Un color desconocido en una manual se pinta gris; en las demás no hay color
      color: e.kind === "manual" ? (isManualColor(e.color) ? e.color : "gray") : null,
      directed: e.directed ?? e.kind === "relation",
      manage:
        e.kind === "manual" && e.manage
          ? {
              linkId: e.manage.linkId,
              visibility: e.manage.visibility,
              visibleTo: e.manage.visibleTo ?? [],
            }
          : null,
    })),
    collections,
    truncated,
    trimmed,
    totalNodes: total_nodes,
    positions: parsePositions(positions),
  };
}
