import { DEFAULT_FORCES, FORCE_RANGES, type GraphForces } from "./forces";

// Cómo le gusta ver el grafo a cada persona. Se guarda en su navegador: no dice nada del mundo.

export type GraphViewPrefs = {
  images: boolean;
  physics: boolean;
  /** Las líneas con más peso, más gruesas. */
  thickness: boolean;
  forces: GraphForces;
};

export const GRAPH_PREFS_KEY = "wiki-graph-view";

export const DEFAULT_GRAPH_PREFS: GraphViewPrefs = {
  images: true,
  physics: true,
  thickness: true,
  forces: DEFAULT_FORCES,
};

const flag = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);

function force(value: unknown, key: keyof typeof FORCE_RANGES): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_FORCES[key];
  return Math.min(Math.max(value, FORCE_RANGES[key].min), FORCE_RANGES[key].max);
}

/** Lee lo guardado; lo que falte o esté roto queda de fábrica. */
export function readGraphPrefs(raw: string | null): GraphViewPrefs {
  let stored: Record<string, unknown>;
  try {
    stored = Object(JSON.parse(raw ?? "{}")) as Record<string, unknown>;
  } catch {
    return DEFAULT_GRAPH_PREFS;
  }
  const forces = Object(stored.forces) as Record<string, unknown>;
  return {
    images: flag(stored.images, true),
    physics: flag(stored.physics, true),
    thickness: flag(stored.thickness, true),
    forces: {
      repulsion: force(forces.repulsion, "repulsion"),
      link: force(forces.link, "link"),
      length: force(forces.length, "length"),
      gravity: force(forces.gravity, "gravity"),
      weights: flag(forces.weights, true),
    },
  };
}
