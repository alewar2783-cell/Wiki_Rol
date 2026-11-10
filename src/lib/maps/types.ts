import type { PinColorKey, PinIconKey } from "./pins";

// Tipos compartidos de los mapas (F8b). Las coordenadas de los pines son píxeles de la imagen base:
// x hacia la derecha, y hacia abajo.

/** Un pin tal como sale de la base, antes de enmascarar lo que quien mira no puede ver. */
export type RawPin = {
  id: string;
  layerId: string | null;
  x: number;
  y: number;
  label: string;
  icon: PinIconKey;
  color: PinColorKey;
  targetPageId: string | null;
  targetMapId: string | null;
};

/** A dónde lleva un pin. «hidden»: apuntaba a algo que quien mira no ve (sale «???», sin destino). */
export type PinTarget =
  | { kind: "none" }
  | { kind: "page"; pageId: string; pageIcon: string | null }
  | { kind: "map"; mapId: string; mapName: string }
  | { kind: "hidden" };

/** Un pin listo para mandar al navegador: no lleva ids de destinos ocultos ni su nombre. */
export type MapPin = {
  id: string;
  layerId: string | null;
  x: number;
  y: number;
  label: string;
  icon: PinIconKey;
  color: PinColorKey;
  target: PinTarget;
};

export type MapLayer = {
  id: string;
  name: string;
  assetId: string;
  opacity: number;
  /** Clave de orden fraccionaria (la de la base): sirve para `generateKeyBetween` con las vecinas. */
  position: string;
};

export type MapData = {
  id: string;
  worldId: string;
  name: string;
  width: number;
  height: number;
  baseAssetId: string;
  page: { id: string; title: string } | null;
  expansionId: string | null;
  layers: MapLayer[];
  pins: MapPin[];
};

/** Una fila de la lista de mapas. */
export type MapSummary = {
  id: string;
  name: string;
  baseAssetId: string;
  expansionName: string | null;
};
