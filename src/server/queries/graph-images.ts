import "server-only";
import type { GraphData } from "@/lib/graph/types";
import { getSectionImages } from "@/server/queries/wiki-sections";

// Solo las páginas con más conexiones llevan imagen: cada una es un archivo que baja el navegador
const MAX_IMAGES = 120;
const CHUNK = 60;

/**
 * La primera imagen de las páginas del grafo, por id. Se lee con los permisos de quien mira. En «Ver como…» no hay
 * imágenes: comprobar cada una como ese personaje sería lento.
 */
export async function getGraphImages(
  data: GraphData | null,
  viewAs?: string | null,
): Promise<Record<string, string>> {
  if (!data || viewAs) return {};
  const ids = data.nodes
    .toSorted((a, b) => b.degree - a.degree)
    .slice(0, MAX_IMAGES)
    .map((node) => node.id);
  const chunks = Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, index) =>
    ids.slice(index * CHUNK, (index + 1) * CHUNK),
  );
  return Object.assign({}, ...(await Promise.all(chunks.map((one) => getSectionImages(one)))));
}
