import type { SectionId } from "./cards";
import { type PanelKind, parsePanelHref } from "./routes";

// Cada apartado de la barra tiene su propia pantalla, con su dirección. Sin React ni servidor.

const SCREENS: Record<SectionId, { path: string; kind: PanelKind }> = {
  wiki: { path: "wiki", kind: "wiki" },
  people: { path: "personajes", kind: "people" },
  world: { path: "mundo", kind: "world" },
  dungeons: { path: "mazmorras", kind: "dungeons" },
  requests: { path: "solicitudes", kind: "requests" },
};

/** La dirección de la pantalla de un apartado. */
export const sectionHref = (worldSlug: string, id: SectionId) =>
  `/w/${worldSlug}/${SCREENS[id].path}`;

/** De qué apartado es la pantalla de una dirección, si es la de uno. */
export function screenSection(worldSlug: string, href: string): SectionId | null {
  const kind = parsePanelHref(worldSlug, href)?.kind;
  const found = Object.entries(SCREENS).find(([, screen]) => screen.kind === kind);
  return (found?.[0] as SectionId | undefined) ?? null; // las claves de SCREENS son los apartados
}

const HOME_OF: Partial<Record<PanelKind, SectionId>> = {
  sheet: "people",
  sheets: "people",
  journal: "people",
  map: "world",
  maps: "world",
  calendar: "world",
  timeline: "world",
  quests: "world",
  graph: "world",
  catalog: "world",
  simulator: "world",
  combat: "world",
  music: "world",
  roulette: "world",
  bestiary: "world",
  dungeon: "dungeons",
  request: "requests",
};

/** Con qué apartado se arranca al entrar directo a una dirección. */
export function startSection(worldSlug: string, href: string): SectionId {
  const kind = parsePanelHref(worldSlug, href)?.kind;
  if (!kind && isBoards(worldSlug, href)) return "world";
  return screenSection(worldSlug, href) ?? (kind && HOME_OF[kind]) ?? "wiki";
}

/** Los tableros no se abren en paneles (por eso no tienen `PanelKind`), pero son de «Mundo». */
const isBoards = (worldSlug: string, href: string) =>
  /^\/tableros(\/|\?|#|$)/.test(href.replace(`/w/${worldSlug}`, ""));

/** ¿Es una ficha? Ahí la lista y los dados arrancan achicados. */
export const isSheet = (worldSlug: string, href: string) =>
  parsePanelHref(worldSlug, href)?.kind === "sheet";

/**
 * ¿Se puede restaurar esta ventana al volver al apartado `id`? La pantalla de otro apartado no: pondría en la barra el
 * apartado ajeno y nunca se llegaría al que se tocó.
 */
export function belongsTo(worldSlug: string, id: SectionId, href: string): boolean {
  const own = screenSection(worldSlug, href);
  return own === null || own === id;
}

/** Las pantallas de apartado que van a lo ancho: con ellas la lista arranca achicada. */
export function isWideScreen(worldSlug: string, href: string): boolean {
  const id = screenSection(worldSlug, href);
  return id === "people" || id === "world" || id === "dungeons";
}
