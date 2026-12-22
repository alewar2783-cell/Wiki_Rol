import { contrastRatio, luminance } from "@/lib/theme/contrast";
import { parsePageIcon } from "@/lib/theme/page-icon";
import type { GalleryIcon } from "@/lib/theme/page-icon-gallery";
import { PIN_COLORS } from "@/lib/maps/pins";
import type { GraphCollection, GraphEdgeKind, ManualColor } from "./types";

// El aspecto del grafo (F10a): tamaños, colores por colección, estilo de aristas e íconos.
// Todo son funciones puras: los colores del tema entran como argumentos, aquí no se lee el DOM.

export const NODE_MIN_SIZE = 24;
export const NODE_MAX_SIZE = 56;

/** El tamaño del nodo en px: crece con la raíz cuadrada del grado, de 24 a 56. */
export function nodeSize(degree: number, maxDegree: number): number {
  if (maxDegree <= 0) return NODE_MIN_SIZE;
  const ratio = Math.sqrt(Math.min(Math.max(degree, 0), maxDegree) / maxDegree);
  return Math.round(NODE_MIN_SIZE + (NODE_MAX_SIZE - NODE_MIN_SIZE) * ratio);
}

// --- Colores por colección ---

const GOLDEN_ANGLE = 137.508;
const SATURATION = 0.65;
const MIN_CONTRAST = 3;

type Hsl = { h: number; s: number; l: number };

function hexToHsl(hex: string): Hsl {
  const red = Number.parseInt(hex.slice(1, 3), 16) / 255;
  const green = Number.parseInt(hex.slice(3, 5), 16) / 255;
  const blue = Number.parseInt(hex.slice(5, 7), 16) / 255;
  if ([red, green, blue].some(Number.isNaN)) return { h: 0, s: 0, l: 0.5 };
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === red) h = ((green - blue) / d) % 6;
  else if (max === green) h = (blue - red) / d + 2;
  else h = (red - green) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

function hslToHex({ h, s, l }: Hsl): string {
  const a = s * Math.min(l, 1 - l);
  const channel = (n: number): string => {
    const k = (n + h / 30) % 12;
    const value = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

/** Mueve la luminosidad en una dirección hasta llegar al contraste mínimo; `null` si no llega. */
function search(hue: number, background: string, towardsLight: boolean): string | null {
  for (let step = 0; step <= 45; step += 1) {
    const l = towardsLight ? 0.5 + step * 0.01 : 0.5 - step * 0.01;
    const color = hslToHex({ h: hue, s: SATURATION, l });
    if (contrastRatio(color, background) >= MIN_CONTRAST) return color;
  }
  return null;
}

/**
 * Ajusta la luminosidad hasta cumplir el contraste: primero hacia lo claro en fondos oscuros y hacia lo
 * oscuro en fondos claros; si no llega (fondos de tono medio), prueba la otra dirección.
 */
function withContrast(hue: number, background: string): string | null {
  const towardsLight = luminance(background) < 0.4;
  return search(hue, background, towardsLight) ?? search(hue, background, !towardsLight);
}

/**
 * Un color por colección: el matiz del acento del tema rotado con el paso áureo (así los matices se
 * reparten lo más separados posible) y la luminosidad ajustada para contrastar ≥ 3 con el fondo.
 * El orden de `collections` fija el color, así que es determinista.
 */
export function collectionColors(
  collections: GraphCollection[],
  theme: { bg: string; accent: string; text: string },
): Map<string, string> {
  const baseHue = hexToHsl(theme.accent).h;
  const colors = new Map<string, string>();
  collections.forEach((collection, index) => {
    const hue = (baseHue + index * GOLDEN_ANGLE) % 360;
    colors.set(collection.id, withContrast(hue, theme.bg) ?? theme.text);
  });
  return colors;
}

// --- Aristas ---

export type EdgeStyle = {
  width: number;
  /** `muted` = la opacidad atenuada del tema; `normal` = la normal. */
  opacityKey: "muted" | "normal";
  arrow: boolean;
  /** Trazo punteado: las conexiones manuales que solo ve el GM. */
  dashed: boolean;
  /** Color propio (solo las manuales); las demás usan los del tema. */
  color: string | null;
};

/** El color de una conexión manual: el mismo de los pines de mapa con ese nombre. */
export function manualColor(color: ManualColor): string {
  return PIN_COLORS[color];
}

type EdgeStyleOptions = { color?: ManualColor | null; hidden?: boolean; directed?: boolean };

/**
 * La mención es fina, gris y sin flecha; la relación es sólida y con flecha; la manual es sólida, con el
 * color elegido, con flecha solo si es dirigida y punteada si está oculta a los jugadores.
 */
export function edgeStyle(kind: GraphEdgeKind, options: EdgeStyleOptions = {}): EdgeStyle {
  if (kind === "manual")
    return {
      width: 2,
      opacityKey: "normal",
      arrow: options.directed ?? false,
      dashed: options.hidden ?? false,
      color: manualColor(options.color ?? "gray"),
    };
  return kind === "relation"
    ? { width: 2, opacityKey: "normal", arrow: true, dashed: false, color: null }
    : { width: 1, opacityKey: "muted", arrow: false, dashed: false, color: null };
}

// --- Íconos ---

const escapeXml = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Los trazos de la galería y su color: el lienzo dibuja cada ícono como una imagen aparte. */
export type NodeIconArt = { paths: Readonly<Record<GalleryIcon, string>>; ink: string };

/**
 * La imagen del ícono de un nodo: un emoji o uno de la galería como SVG en un data URL, una imagen subida como la ruta
 * del mundo, y `null` si no hay ícono o no es válido.
 */
export function nodeIconUrl(
  icon: string | null,
  worldSlug: string,
  art?: NodeIconArt,
): string | null {
  const parsed = parsePageIcon(icon);
  if (parsed.kind === "gallery") {
    if (!art) return null;
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 256 256">` +
      `<path fill="${escapeXml(art.ink)}" d="${art.paths[parsed.key]}"/></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }
  if (parsed.kind === "image")
    return `/w/${encodeURIComponent(worldSlug)}/imagen/${parsed.assetId}`;
  if (parsed.kind === "emoji") {
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
      `<text x="32" y="32" font-size="44" text-anchor="middle" dominant-baseline="central">${escapeXml(parsed.text)}</text></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }
  return null;
}
