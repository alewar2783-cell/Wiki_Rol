import { pageHref } from "@/lib/page-path";
import { pinHtml, type PinIconKey } from "./pins";
import type { MapLayer, MapPin, PinTarget } from "./types";

// Lógica pura del visor de mapas (F8b): límites, capas, el HTML de cada pin y los clics. Va aparte
// del canvas para poder probarla sin Leaflet ni navegador. Las coordenadas de Leaflet (eje Y
// invertido) se calculan solo con `toLatLng` de pins.ts.

type Size = { width: number; height: number };

/** Cada paso de zoom es de un cuarto de nivel (rueda y pellizco suaves). */
export const MAP_ZOOM_SNAP = 0.25;
/** Cuántos niveles se puede acercar más allá del encaje. */
export const ZOOM_IN_LEVELS = 3;
/** Cuánto se puede salir del borde de la imagen, como fracción de cada lado. */
export const MAX_BOUNDS_MARGIN = 0.2;

export type LeafletBounds = [[number, number], [number, number]];

/** La imagen base en coordenadas de Leaflet: del origen a [alto, ancho]. */
export const imageBounds = ({ width, height }: Size): LeafletBounds => [
  [0, 0],
  [height, width],
];

/** Hasta dónde se puede desplazar el mapa: la imagen más un margen por cada lado. */
export const maxBoundsFor = (
  { width, height }: Size,
  margin: number = MAX_BOUNDS_MARGIN,
): LeafletBounds => [
  [0 - height * margin, 0 - width * margin], // «0 -» evita un -0
  [height * (1 + margin), width * (1 + margin)],
];

/** El zoom máximo, a partir del que encaja la imagen en pantalla (que es el mínimo). */
export const maxZoomFor = (fitZoom: number) => fitZoom + ZOOM_IN_LEVELS;

/** La ruta estable de una imagen de mapa o de capa (302 a la URL firmada si hay permiso). */
export const mapImageUrl = (worldSlug: string, assetId: string) =>
  `/w/${worldSlug}/mapa/${assetId}`;

// --- Edición ----------------------------------------------------------------------------------------

/**
 * Lo que el modo edición (solo GM, Tarea 8) le pide al visor. Todo es opcional: si el visor no
 * recibe `editor` es de solo lectura (los enlaces de los pines navegan). Con `editor`, un clic en
 * un pin NO navega: avisa a `onPinClick`. Los puntos van en píxeles de la imagen base (x hacia la
 * derecha, y hacia abajo), ya dentro de ella.
 */
export type MapEditorHandlers = {
  /** Clic en un lugar vacío de la imagen (los clics en el margen fuera de la imagen se ignoran). */
  onMapClick?: (point: { x: number; y: number }) => void;
  /** Clic en un pin. */
  onPinClick?: (pinId: string) => void;
  /**
   * Un pin arrastrado y soltado en un punto nuevo (solo si `draggablePins`). Si devuelve una promesa
   * que se resuelve en `false` (no se pudo guardar), el visor devuelve el pin a donde estaba.
   */
  onPinMoved?: (pinId: string, point: { x: number; y: number }) => void | Promise<boolean | void>;
  /** Se pueden arrastrar los pines. Por defecto no. */
  draggablePins?: boolean;
  /** El pin seleccionado (se dibuja resaltado). */
  selectedPinId?: string | null;
};

// --- Capas ------------------------------------------------------------------------------------------

/**
 * Qué capas están encendidas. El estado local guarda solo las que se apagaron (`off`): así las
 * capas que aparecen después (las crea el GM) nacen encendidas.
 */
export const layersOn = (
  layers: MapLayer[],
  off: Record<string, boolean>,
): Record<string, boolean> => Object.fromEntries(layers.map((layer) => [layer.id, !off[layer.id]]));

/**
 * Las capas encendidas en orden de apilado: la primera queda abajo y la última arriba. La base
 * ordena `position` con collate "C" (por código de carácter), igual que `<` en JS para ASCII.
 */
export const stackedLayers = (layers: MapLayer[], on: Record<string, boolean>): MapLayer[] =>
  layers
    .filter((layer) => on[layer.id])
    .sort((a, b) => (a.position < b.position ? -1 : a.position > b.position ? 1 : 0));

/** Un pin de una capa apagada no se dibuja; los pines sueltos (sin capa) siempre. */
export const visiblePins = (pins: MapPin[], on: Record<string, boolean>): MapPin[] =>
  pins.filter((pin) => pin.layerId === null || on[pin.layerId]);

// --- Pines ------------------------------------------------------------------------------------------

export type PinMarkerContext = {
  worldSlug: string;
  /** El mapa que se está viendo: los enlaces a otros mapas llevan `?desde=` para poder volver. */
  mapId: string;
  /** El SVG del ícono de Lucide (lo da el componente; aquí no se importa React). */
  iconSvg: (key: PinIconKey) => string;
};

const pinHref = (target: PinTarget, ctx: PinMarkerContext): string | null => {
  if (target.kind === "page") return pageHref(ctx.worldSlug, target.pageId);
  if (target.kind === "map") return `/w/${ctx.worldSlug}/mapas/${target.mapId}?desde=${ctx.mapId}`;
  return null;
};

/**
 * El HTML del `divIcon` de un pin y el texto del recuadro al pasar el ratón. Hacia una página:
 * enlace con `data-mention-id` (la vista previa de las menciones lo reconoce). Hacia un mapa:
 * enlace sin él, con un recuadro con el nombre. Sin destino o enmascarado: un `span`.
 */
export function pinMarker(
  pin: MapPin,
  ctx: PinMarkerContext,
): { html: string; tooltip: string | null } {
  const { target } = pin;
  const html = pinHtml({
    label: pin.label,
    icon: pin.icon,
    color: pin.color,
    pageIcon: target.kind === "page" ? target.pageIcon : null,
    href: pinHref(target, ctx),
    mentionId: target.kind === "page" ? target.pageId : null,
    iconSvg: ctx.iconSvg(pin.icon),
  });
  return { html, tooltip: target.kind === "map" ? target.mapName : null };
}

/** La clase del contenedor del `divIcon`: el pin seleccionado del modo edición va resaltado. */
export const pinWrapClass = (selected: boolean) =>
  selected ? "wiki-map-pin-wrap is-selected" : "wiki-map-pin-wrap";

// --- Clics ------------------------------------------------------------------------------------------

type ClickLike = {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
};

/** ¿Pide el navegador (nueva pestaña, ventana, descarga) y no la navegación de la app? */
export const isModifiedClick = (event: ClickLike) =>
  event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

/** Solo direcciones del sitio («/…»): nunca «//otro.sitio», «/\otro» ni «https://…». */
export const isInternalHref = (href: string | null | undefined): href is string =>
  typeof href === "string" && /^\/(?![/\\])/.test(href);

const DRAG_THRESHOLD_PX = 5;

/**
 * ¿Este clic es el final de un arrastre del mapa (empezado sobre un pin) y no un clic en el pin?
 * Un clic de teclado (Enter sobre un enlace enfocado) llega con `detail` 0 y coordenadas que no
 * dicen nada: nunca es un arrastre aunque antes hubiera una pulsación del ratón.
 */
export function isDragClick({
  start,
  detail,
  x,
  y,
  threshold = DRAG_THRESHOLD_PX,
}: {
  /** Dónde se pulsó el botón por última vez (null si no hubo pulsación desde el último clic). */
  start: { x: number; y: number } | null;
  /** `event.detail` del clic: 0 si lo generó el teclado. */
  detail: number;
  x: number;
  y: number;
  threshold?: number;
}): boolean {
  if (!start || detail === 0) return false;
  return Math.hypot(x - start.x, y - start.y) > threshold;
}
