import { generateKeyBetween } from "fractional-indexing";
import { MAX_LAYERS, MAX_PINS } from "./limits";
import { clampPoint, type PinColorKey, type PinIconKey } from "./pins";
import type { MapLayer, MapPin } from "./types";

// Lógica pura del modo edición del GM (F8b, Tarea 8): qué pin nace al hacer clic, qué clave de orden
// le toca a una capa que sube o baja, y qué destinos se ofrecen. Va aparte de los componentes para
// poder probarla sin navegador.

type Point = { x: number; y: number };
type Size = { width: number; height: number };

/** Un punto listo para guardar: dentro de la imagen, o null si no es un número (NaN, infinito). */
export function sanitizePoint(point: Point, size: Size): Point | null {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  return clampPoint(point, size);
}

export const NEW_PIN_ICON: PinIconKey = "pin";
export const NEW_PIN_COLOR: PinColorKey = "gold";

/** Los datos del pin que nace al hacer clic en el mapa (ícono genérico, oro, sin etiqueta ni destino). */
export function newPinInput(point: Point, size: Size) {
  const clean = sanitizePoint(point, size);
  if (!clean) return null;
  return {
    layerId: null,
    x: clean.x,
    y: clean.y,
    label: "",
    icon: NEW_PIN_ICON,
    color: NEW_PIN_COLOR,
    targetPageId: null,
    targetMapId: null,
  };
}

/** Lo que el formulario de un pin edita. */
export type PinFormValue = {
  label: string;
  icon: PinIconKey;
  color: PinColorKey;
  layerId: string | null;
  targetPageId: string | null;
  targetMapId: string | null;
};

export function pinFormValue(pin: MapPin): PinFormValue {
  return {
    label: pin.label,
    icon: pin.icon,
    color: pin.color,
    layerId: pin.layerId,
    targetPageId: pin.target.kind === "page" ? pin.target.pageId : null,
    targetMapId: pin.target.kind === "map" ? pin.target.mapId : null,
  };
}

// --- Capas ------------------------------------------------------------------------------------------

const byPosition = (a: MapLayer, b: MapLayer) =>
  a.position < b.position ? -1 : a.position > b.position ? 1 : 0;

/** Las capas de abajo hacia arriba (la última queda encima). La lista original no se toca. */
export const sortedLayers = (layers: MapLayer[]): MapLayer[] => [...layers].sort(byPosition);

/** La clave de una capa nueva: va arriba de todas. */
export function nextLayerPosition(layers: MapLayer[]): string {
  const sorted = sortedLayers(layers);
  return generateKeyBetween(sorted.at(-1)?.position ?? null, null);
}

/**
 * La clave nueva de una capa que sube («up», más cerca de arriba) o baja un puesto: va justo entre
 * sus dos vecinas del lado al que se mueve. Null si no puede moverse (ya está en el extremo, no
 * existe o las claves vecinas no permiten una intermedia).
 */
export function movedLayerPosition(
  layers: MapLayer[],
  layerId: string,
  direction: "up" | "down",
): string | null {
  const sorted = sortedLayers(layers);
  const index = sorted.findIndex((layer) => layer.id === layerId);
  if (index === -1) return null;
  try {
    if (direction === "up") {
      const next = sorted[index + 1];
      if (!next) return null;
      return generateKeyBetween(next.position, sorted[index + 2]?.position ?? null);
    }
    const previous = sorted[index - 1];
    if (!previous) return null;
    return generateKeyBetween(sorted[index - 2]?.position ?? null, previous.position);
  } catch {
    // Claves iguales o mal formadas: `generateKeyBetween` exige a < b
    return null;
  }
}

export const canMoveLayer = (layers: MapLayer[], layerId: string, direction: "up" | "down") => {
  const sorted = sortedLayers(layers);
  const index = sorted.findIndex((layer) => layer.id === layerId);
  if (index === -1) return false;
  return direction === "up" ? index < sorted.length - 1 : index > 0;
};

// --- Destinos y límites -----------------------------------------------------------------------------

/** Los mapas a los que un pin puede llevar: todos menos el propio. */
export const destinationMaps = <T extends { id: string }>(maps: T[], currentMapId: string): T[] =>
  maps.filter((map) => map.id !== currentMapId);

export const layerLimitReached = (count: number) => count >= MAX_LAYERS;
export const pinLimitReached = (count: number) => count >= MAX_PINS;
