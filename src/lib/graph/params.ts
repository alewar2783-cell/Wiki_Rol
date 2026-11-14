import { z } from "zod";
import { GRAPH_MAX_HOPS } from "./types";

// Los parámetros del grafo viven en la URL (`/w/<slug>/grafo?c=…&foco=…&saltos=…&huerfanas=1`) para
// poder compartir y recargar una vista. Todo lo que no sea válido se ignora, nunca falla.

export type GraphParams = {
  collectionIds: string[];
  focus: string | null;
  hops: 1 | 2 | 3;
  orphans: boolean;
};

const MAX_COLLECTIONS = 10;
const uuid = z.uuid();

const isUuid = (value: string): boolean => uuid.safeParse(value).success;

/** Un parámetro repetido llega como lista: se usa el primer valor. */
const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

export function parseGraphParams(
  query: Record<string, string | string[] | undefined>,
): GraphParams {
  const collectionIds = (first(query.c) ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(isUuid)
    .slice(0, MAX_COLLECTIONS);

  const focusValues = Array.isArray(query.foco) ? query.foco : [query.foco];
  const focus = focusValues.find(
    (value): value is string => typeof value === "string" && isUuid(value),
  );

  const rawHops = first(query.saltos);
  const hopsNumber = rawHops !== undefined && /^\d+$/.test(rawHops) ? Number(rawHops) : 1;
  const hops = (Math.min(Math.max(hopsNumber, 1), GRAPH_MAX_HOPS) || 1) as 1 | 2 | 3;

  return { collectionIds, focus: focus ?? null, hops, orphans: first(query.huerfanas) === "1" };
}

/** La dirección del grafo; omite lo que está en su valor por defecto. */
export function graphHref(worldSlug: string, params: Partial<GraphParams>): string {
  const parts: string[] = [];
  if (params.collectionIds?.length)
    parts.push(`c=${params.collectionIds.map(encodeURIComponent).join(",")}`);
  if (params.focus) parts.push(`foco=${encodeURIComponent(params.focus)}`);
  if (params.hops && params.hops !== 1) parts.push(`saltos=${params.hops}`);
  if (params.orphans) parts.push("huerfanas=1");
  const base = `/w/${encodeURIComponent(worldSlug)}/grafo`;
  return parts.length ? `${base}?${parts.join("&")}` : base;
}
