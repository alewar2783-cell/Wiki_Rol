import { parsePageSegment } from "@/lib/page-path";

// Qué pantallas del mundo se pueden abrir en un panel y cómo se reconoce una dirección. Sin React ni servidor: lo usan la
// barra, la lista y la acción que dibuja un panel lateral.

export type PanelKind =
  | "home"
  | "wiki"
  | "people"
  | "world"
  | "tools"
  | "dice"
  | "page"
  | "sheet"
  | "sheets"
  | "item"
  | "ability"
  | "map"
  | "maps"
  | "dungeon"
  | "dungeons"
  | "calendar"
  | "timeline"
  | "quests"
  | "graph"
  | "catalog"
  | "journal"
  | "requests"
  | "request"
  | "session"
  | "simulator"
  | "combat"
  | "music"
  | "chest"
  | "roulette"
  | "bestiary"
  | "settings"
  | "calendars"
  | "trash"
  | "audit";

export type PanelRoute = {
  kind: PanelKind;
  /** Lo que identifica al panel: dos direcciones de lo mismo (con otro título o filtro) comparten clave. */
  key: string;
  /** La dirección completa, con su consulta y su ancla. */
  href: string;
  /** El tramo variable de la dirección (la página, la ficha, el mapa…). */
  id: string | null;
  /** Un objeto o una habilidad (`id` es su ficha): su código. */
  part?: string;
  /** Una dirección linda («/fichas/los-lobos/lyra», «/p/la-cueva»): sus tramos. La base dice a qué lleva; no sirve para comparar paneles. */
  named?: [name: string] | [scope: string, name: string];
  query: Record<string, string>;
};

const STATIC: Record<string, PanelKind> = {
  "": "home",
  wiki: "wiki",
  personajes: "people",
  mundo: "world",
  herramientas: "tools",
  dados: "dice",
  fichas: "sheets",
  mapas: "maps",
  mazmorras: "dungeons",
  calendario: "calendar",
  linea: "timeline",
  misiones: "quests",
  grafo: "graph",
  catalogo: "catalog",
  diario: "journal",
  solicitudes: "requests",
  simulador: "simulator",
  combate: "combat",
  musica: "music",
  cofre: "chest",
  ruleta: "roulette",
  bestiario: "bestiary",
  ajustes: "settings",
  "ajustes/calendarios": "calendars",
  papelera: "trash",
  auditoria: "audit",
};

const WITH_ID: Record<string, PanelKind> = {
  p: "page",
  fichas: "sheet",
  mapas: "map",
  mazmorras: "dungeon",
  solicitudes: "request",
  sesiones: "session",
};

/** Lo que se abre de una ficha en su propio panel: /fichas/<id>/objeto/<id>. */
const SHEET_PARTS: Record<string, PanelKind> = { objeto: "item", habilidad: "ability" };

/** La pantalla de una dirección del mundo, o null si no es una que vaya en un panel (una imagen, otro mundo, otro sitio). */
export function parsePanelHref(worldSlug: string, href: string): PanelRoute | null {
  let url: URL;
  try {
    url = new URL(href, "http://wiki.invalid");
  } catch {
    return null;
  }
  if (url.origin !== "http://wiki.invalid") return null;
  const root = `/w/${worldSlug}`;
  const pathname = url.pathname.replace(/\/+$/, "");
  if (pathname !== root && !pathname.startsWith(`${root}/`)) return null;
  const path = pathname.slice(root.length + 1);
  const base = {
    href: `${pathname}${url.search}${url.hash}`,
    query: Object.fromEntries(url.searchParams),
  };

  const fixed = Object.hasOwn(STATIC, path) ? STATIC[path] : undefined;
  if (fixed) return { ...base, kind: fixed, key: path || "inicio", id: null };

  const [section = "", id = "", ...rest] = path.split("/");
  const kind = Object.hasOwn(WITH_ID, section) ? WITH_ID[section] : undefined;
  if (!kind || !id) return null;
  const [piece = "", part = ""] = rest;
  const partKind = Object.hasOwn(SHEET_PARTS, piece) ? SHEET_PARTS[piece] : undefined;
  if (kind === "sheet" && rest.length === 2 && partKind && part) {
    return { ...base, kind: partKind, key: path, id, part };
  }
  if (rest.length > 0) {
    const [name] = rest;
    if ((kind !== "sheet" && kind !== "page") || rest.length > 1 || !name) return null;
    // /fichas/<id>/importar es otra pantalla, no un personaje
    if (kind === "sheet" && name === "importar") return null;
    return { ...base, kind, key: path, id: null, named: [id, name] };
  }
  if (kind !== "page") return { ...base, kind, key: `${section}/${id}`, id };
  const parsed = parsePageSegment(id);
  if (!parsed) return { ...base, kind, key: path, id: null, named: [id] };
  const short = ("fullId" in parsed ? parsed.fullId : parsed.shortId).slice(-8);
  return { ...base, kind, key: `p/${short}`, id };
}

/** ¿Las dos direcciones son del mismo panel? */
export function samePanel(worldSlug: string, a: string, b: string): boolean {
  const left = parsePanelHref(worldSlug, a);
  return left !== null && left.key === parsePanelHref(worldSlug, b)?.key;
}

/** Lo abierto de una ficha: un objeto o una habilidad. */
export const isSheetPart = (route: PanelRoute | null) =>
  route?.kind === "item" || route?.kind === "ability";

/**
 * En qué panel va lo que se abre «al lado»: el objeto o la habilidad toma el lugar del que ya estaba abierto de esa misma
 * ficha, así no se amontonan; y nunca tapa el panel desde donde se tocó. `panels`: el principal y los laterales.
 */
export function besideSlot(
  worldSlug: string,
  panels: readonly string[],
  from: number,
  href: string,
  max: number,
): number | "beside" {
  const route = parsePanelHref(worldSlug, href);
  if (isSheetPart(route)) {
    const taken = panels.findIndex((open) => {
      const other = parsePanelHref(worldSlug, open);
      return isSheetPart(other) && other?.id === route?.id;
    });
    if (taken >= 0) return taken;
  }
  return panels.length > max && from === max ? max - 1 : "beside";
}

/** El inicio aparece solo cuando no hay nada abierto: no es un panel que se ponga al lado de otro. */
export const canSitBeside = (route: PanelRoute) => route.kind !== "home";
