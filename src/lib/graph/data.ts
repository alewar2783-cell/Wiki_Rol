import { z } from "zod";
import type { GraphData } from "./types";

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
  kind: z.enum(["mention", "relation"]),
  source: z.string(),
  target: z.string(),
  label: z.string().nullable(),
});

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
});

/** Pasa lo que devuelve la RPC a `GraphData`; `null` si no tiene esa forma. */
export function parseGraphData(raw: unknown): GraphData | null {
  const parsed = rawGraph.safeParse(raw);
  if (!parsed.success) return null;
  const { nodes, edges, collections, truncated, trimmed, total_nodes } = parsed.data;
  return {
    nodes: nodes.map((n) => ({
      id: n.id,
      title: n.title,
      icon: n.icon,
      kind: n.kind,
      collectionId: n.collection_id,
      degree: n.degree,
    })),
    edges,
    collections,
    truncated,
    trimmed,
    totalNodes: total_nodes,
  };
}
