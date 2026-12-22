import { es } from "@/i18n/es";
import { HIDDEN_LABEL } from "@/lib/hidden-label";
import { galleryIconHref, parsePageIcon } from "@/lib/theme/page-icon";
import type { MapPin, PinTarget, RawPin } from "./types";

// Pines de un mapa (F8b): claves de íconos y colores, coordenadas y el HTML del marcador.
// Todo es puro (sin DOM): Leaflet y los íconos viven en los componentes del navegador.

/** Claves de ícono, las que se guardan en la base: no se renombran. El dibujo de cada una está en `pin-icons.tsx`. «page»: usa el emoji de la página destino. */
export const PIN_ICONS = [
  "pin",
  "castle",
  "city",
  "temple",
  "camp",
  "mountain",
  "forest",
  "ship",
  "port",
  "danger",
  "battle",
  "flag",
  "house",
  "tavern",
  "treasure",
  "fire",
  "water",
  "mine",
  "crossroads",
  "landmark",
  "star",
  "question",
  "page",
] as const;
export type PinIconKey = (typeof PIN_ICONS)[number];

export const PIN_COLORS = {
  gold: "#d4a24c",
  red: "#c0392b",
  green: "#2e8b57",
  blue: "#2f6fb5",
  purple: "#7d4fb0",
  white: "#f2f2f2",
  black: "#222222",
  gray: "#8a8a8a",
} as const satisfies Record<string, string>;
export type PinColorKey = keyof typeof PIN_COLORS;
export const PIN_COLOR_KEYS = Object.keys(PIN_COLORS) as [PinColorKey, ...PinColorKey[]];

// Colores claros: el ícono va en oscuro para que se lea
const DARK_INK: ReadonlySet<PinColorKey> = new Set(["gold", "white", "gray"]);

// --- Coordenadas ---------------------------------------------------------------------------------
// Leaflet con CRS.Simple usa [lat, lng] con lat hacia arriba; la imagen cuenta y hacia abajo.

type Point = { x: number; y: number };

export const toLatLng = (point: Point, height: number): [number, number] => [
  height - point.y,
  point.x,
];

export const fromLatLng = (latlng: [number, number], height: number): Point => ({
  x: latlng[1],
  y: height - latlng[0],
});

/** Deja el punto dentro de la imagen. */
export const clampPoint = (point: Point, size: { width: number; height: number }): Point => ({
  x: Math.min(size.width, Math.max(0, point.x)),
  y: Math.min(size.height, Math.max(0, point.y)),
});

// --- HTML del marcador ----------------------------------------------------------------------------

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);

/**
 * Solo direcciones del sitio: «//otro.sitio», «/\otro» y «https://…» llevarían a otra parte. Tampoco
 * valen los caracteres de control: el navegador los quita al leer, y «/<tab>/otro.sitio» sería «//otro.sitio».
 */
const isSiteHref = (href: string) => /^\/(?![/\\])[^\u0000-\u001f]*$/.test(href);

export type PinHtmlInput = {
  label: string;
  icon: PinIconKey;
  color: PinColorKey;
  /** El ícono de la página destino (solo se usa con el ícono «page» y si es un emoji o uno de la galería). */
  pageIcon: string | null;
  href: string | null;
  mentionId: string | null;
  /** El SVG del ícono (Phosphor), ya hecho por quien llama: es markup propio, no texto del GM. */
  iconSvg: string;
};

/**
 * El HTML del `divIcon` de un pin. Si lleva destino es un enlace con `data-mention-id` (así la vista
 * previa de las menciones lo reconoce); si no, un `span`. Todo texto del GM sale escapado.
 */
export function pinHtml(pin: PinHtmlInput): string {
  const hex = PIN_COLORS[pin.color] ?? PIN_COLORS.gold;
  const ink = DARK_INK.has(pin.color) ? "#1a1a1a" : "#ffffff";

  const pageIcon = pin.icon === "page" ? parsePageIcon(pin.pageIcon) : null;
  const glyph =
    pageIcon?.kind === "emoji"
      ? escapeHtml(pageIcon.text)
      : pageIcon?.kind === "gallery"
        ? `<svg width="16" height="16" aria-hidden="true"><use href="${galleryIconHref(pageIcon.key)}"/></svg>`
        : pin.iconSvg;

  const label = pin.label
    ? `<span class="wiki-map-pin__label">${escapeHtml(pin.label)}</span>`
    : "";
  const inner = `<span class="wiki-map-pin__icon">${glyph}</span>${label}`;
  const style = `--pin-color:${hex};--pin-ink:${ink}`;

  if (pin.href && isSiteHref(pin.href)) {
    const mention = pin.mentionId ? ` data-mention-id="${escapeHtml(pin.mentionId)}"` : "";
    // Un enlace con solo un SVG no tiene nombre accesible: aria-label con la etiqueta (o un texto genérico)
    const name = escapeHtml(pin.label || es.maps.pinFallbackLabel);
    return `<a class="wiki-map-pin" href="${escapeHtml(pin.href)}"${mention} aria-label="${name}" style="${style}">${inner}</a>`;
  }
  return `<span class="wiki-map-pin" style="${style}">${inner}</span>`;
}

// --- Enmascarado ----------------------------------------------------------------------------------

type VisibleTargets = {
  pages: Map<string, { icon: string | null }>;
  maps: Map<string, { name: string }>;
};

/**
 * Convierte los pines de la base en los que ve quien mira. Un pin hacia una página o un mapa que
 * esa persona no ve queda como un «???» gris, sin destino: el nombre real no sale del servidor
 * (S-06). `visible` trae SOLO lo que quien mira puede ver (ya filtrado por la base).
 */
export function maskPins(pins: RawPin[], visible: VisibleTargets): MapPin[] {
  return pins.map((pin) => {
    const base = {
      id: pin.id,
      layerId: pin.layerId,
      x: pin.x,
      y: pin.y,
      icon: pin.icon,
      color: pin.color,
    };

    let target: PinTarget = { kind: "none" };
    let hidden = false;
    if (pin.targetPageId) {
      const page = visible.pages.get(pin.targetPageId);
      if (page) target = { kind: "page", pageId: pin.targetPageId, pageIcon: page.icon };
      else hidden = true;
    } else if (pin.targetMapId) {
      const map = visible.maps.get(pin.targetMapId);
      if (map) target = { kind: "map", mapId: pin.targetMapId, mapName: map.name };
      else hidden = true;
    }

    if (hidden) {
      // Es un «???» gris con el ícono genérico: ni el ícono ni el color insinúan qué hay detrás
      return {
        ...base,
        icon: "pin",
        color: "gray",
        label: HIDDEN_LABEL,
        target: { kind: "hidden" },
      };
    }
    return { ...base, label: pin.label, target };
  });
}
