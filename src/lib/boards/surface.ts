// Puente entre lo que guarda la base (src/lib/boards/types.ts) y lo que dibuja el motor de
// superficie (src/lib/surface). Funciones puras: sin React ni servidor.
import type { BoardKind, BoardTemplate, BoardView, Card, EdgeColor } from "@/lib/boards/types";
import type { Card as PanelCard } from "@/lib/panels/cards";
import type { Direction, SurfaceColor, SurfaceEdge, SurfaceNode } from "@/lib/surface/types";
import type { TemplateId } from "@/lib/surface/templates";

type Manage = NonNullable<BoardView["nodes"][number]["manage"]>;

/** Una tarjeta o nota de un tablero, con lo que el motor necesita (`title`, `x`, `y`). */
export type BoardSurfaceNode = SurfaceNode & {
  card: Card | null;
  note: string | null;
  /** Solo el GM sin «Ver como…»: quién la ve hoy. */
  manage?: Manage;
};
export type BoardSurfaceEdge = SurfaceEdge & { manage?: Manage };

const TEMPLATE_TO_SURFACE: Record<BoardTemplate, TemplateId> = {
  blank: "blanco",
  family: "familia",
  organization: "organizacion",
  military: "militar",
  court: "corte",
};

export const templateToSurface = (template: BoardTemplate): TemplateId =>
  TEMPLATE_TO_SURFACE[template];

/** Los ocho colores de la base, a los cinco del motor (los que no tienen par van al más cercano). */
const COLOR_TO_SURFACE: Record<EdgeColor, SurfaceColor> = {
  gold: "warning",
  red: "danger",
  green: "success",
  blue: "link",
  purple: "link",
  white: "muted",
  black: "muted",
  gray: "muted",
};
const COLOR_TO_DATA: Record<SurfaceColor, EdgeColor> = {
  muted: "gray",
  link: "blue",
  success: "green",
  warning: "gold",
  danger: "red",
};

export const colorToData = (color: SurfaceColor | null | undefined): EdgeColor =>
  color ? COLOR_TO_DATA[color] : "gray";

export const directionToData = (direction: Direction | null | undefined) => ({
  directed: direction === "forward" || direction === "both",
  bothWays: direction === "both",
});

const directionFromData = (directed: boolean, bothWays: boolean): Direction =>
  directed ? (bothWays ? "both" : "forward") : "none";

const NOTE_TITLE_MAX = 40;
const noteTitle = (note: string) => {
  const first = note.split("\n")[0]!.trim();
  return first.length > NOTE_TITLE_MAX ? `${first.slice(0, NOTE_TITLE_MAX - 1)}…` : first;
};

/** Lo que devuelve `getBoard` ya viene filtrado por la base; acá solo cambia la forma. */
export function viewToSurface(view: BoardView): {
  nodes: BoardSurfaceNode[];
  edges: BoardSurfaceEdge[];
} {
  const tree = view.board.kind === "tree";
  return {
    nodes: view.nodes.map((n) => ({
      id: n.id,
      x: n.x,
      y: n.y,
      title: n.card?.title ?? noteTitle(n.note ?? ""),
      card: n.card,
      note: n.note,
      manage: n.manage,
    })),
    edges: view.edges.map((e) => ({
      id: e.id,
      from: e.source,
      to: e.target,
      label: e.label || null,
      type: tree ? e.type : null,
      color: tree ? null : COLOR_TO_SURFACE[e.color],
      direction: directionFromData(e.directed, e.bothWays),
      manage: e.manage,
    })),
  };
}

export const isTree = (kind: BoardKind) => kind === "tree";

const ADDRESS_ROUTES: Record<string, Card["type"]> = {
  p: "page",
  mapas: "map",
  mazmorras: "dungeon",
  tableros: "board",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `/w/<mundo>/p/<id>` y compañía → la tarjeta a poner; null si no es una (o es de otro mundo). */
export function parseCardAddress(
  address: string,
  worldSlug: string,
): { type: Card["type"]; id: string } | null {
  const [, w, slug, route, id, ...rest] = address.split(/[?#]/)[0]!.split("/");
  if (w !== "w" || slug !== worldSlug || rest.length > 0 || !route || !id) return null;
  const type = ADDRESS_ROUTES[route];
  return type && UUID.test(id) ? { type, id } : null;
}

export type Placeable = { type: Card["type"]; id: string; title: string };

/**
 * Una tarjeta de la lista → lo que se pone en un tablero; null si es una herramienta o un diario (la base no los acepta).
 * Hace falta la tarjeta y no alcanza su dirección: la de una página lleva el título y el id corto, no el id completo.
 */
export function toPlaceable(card: PanelCard, worldSlug: string): Placeable | null {
  if (card.tool || card.kind === "journal") return null;
  const pageId = card.kind === "sheet" ? card.pageId : card.id;
  if (pageId) return { type: "page", id: pageId, title: card.title };
  const parsed = parseCardAddress(card.href, worldSlug);
  return parsed && { ...parsed, title: card.title };
}

/** Todo lo que se puede poner, una vez cada cosa (una ficha y su página son la misma tarjeta). */
export function listPlaceable(
  cards: PanelCard[],
  worldSlug: string,
): (Placeable & { kind: PanelCard["kind"] })[] {
  const byId = new Map<string, Placeable & { kind: PanelCard["kind"] }>();
  for (const card of cards) {
    const found = toPlaceable(card, worldSlug);
    if (found && !byId.has(found.id)) byId.set(found.id, { ...found, kind: card.kind });
  }
  return [...byId.values()];
}

export function cardHref(worldSlug: string, card: Card): string {
  const base = `/w/${worldSlug}`;
  if (card.type === "page") return `${base}/p/${card.id}`;
  if (card.type === "map") return `${base}/mapas/${card.id}`;
  if (card.type === "dungeon") return `${base}/mazmorras/${card.id}`;
  return `${base}/tableros/${card.id}`;
}
