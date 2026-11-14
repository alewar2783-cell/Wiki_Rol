"use client";

import L from "leaflet";
import { useEffect, useMemo, useRef } from "react";
import { useMap } from "react-leaflet";
import { type FogMask, toRgba } from "@/lib/fog/mask";
import { fogBounds } from "./fog-state";

// F9b (niebla de guerra): la niebla como una imagen negra sobre el mapa. La máscara (una celda = un
// píxel) se pinta en un <canvas> de cols × rows, se pasa a data URL y se estira sobre los límites de la
// imagen con un `L.imageOverlay`; el CSS (`.wiki-fog-image`, en map-canvas.css) suaviza el borde.
//
// Va DENTRO de `MapContainer` (usa `useMap()`): cuando `MapCanvas` cambia su `key` al volver a mostrarse
// la pantalla (Activity), el mapa nace de nuevo y esta capa con él, sin nada que limpiar a mano.

/**
 * Nombre del `pane` propio: por encima de los pines (`markerPane`, 600) y por DEBAJO de los tooltips y
 * popups de Leaflet (`tooltipPane` y `popupPane`, 650 y 700), para que la etiqueta de un pin visible no
 * quede tapada por la niebla. (El diseño decía 650; se baja a 640 adrede.) Sin recibir clics.
 */
const FOG_PANE = "fogPane";
const FOG_PANE_Z_INDEX = "640";

/** La máscara como imagen: negro con `alpha` en las celdas ocultas y transparente en las reveladas. */
function maskToDataUrl(mask: FogMask, alpha: number): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = mask.cols;
  canvas.height = mask.rows;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const rgba = toRgba(mask, alpha);
  context.putImageData(new ImageData(new Uint8ClampedArray(rgba), mask.cols, mask.rows), 0, 0);
  return canvas.toDataURL();
}

const NO_GRID = { cols: 0, rows: 0, cell: 0 };

type Props = {
  mask: FogMask | null;
  /** Opacidad de las celdas ocultas (255 jugador, menos para el GM). */
  alpha: number;
  /** Medidas del mapa: solo el alto cuenta (la imagen se ancla arriba a la izquierda, ver `fogBounds`). */
  size: { width: number; height: number };
};

export function FogLayer({ mask, alpha, size }: Props) {
  const map = useMap();
  // La imagen mide `cols * cell` × `rows * cell` px del mapa (puede pasarse del mapa hasta una celda)
  const cols = mask?.cols;
  const rows = mask?.rows;
  const cell = mask?.cell;
  const height = size.height;
  const bounds = useMemo(
    () =>
      cols && rows && cell ? fogBounds({ cols, rows, cell }, height) : fogBounds(NO_GRID, height),
    [cols, rows, cell, height],
  );
  const url = useMemo(() => (mask ? maskToDataUrl(mask, alpha) : null), [mask, alpha]);
  const active = url !== null;

  // La URL que debe tener el overlay; se declara antes de los efectos que la leen, así llega ya puesta
  const latestUrl = useRef(url);
  const overlayRef = useRef<L.ImageOverlay | null>(null);
  const appliedUrl = useRef<string | null>(null);
  useEffect(() => {
    latestUrl.current = url;
  }, [url]);

  // Crear y quitar la capa: solo cuando hay o deja de haber niebla, o cambian los límites del mapa
  useEffect(() => {
    const first = latestUrl.current;
    if (!active || !first) return;
    const pane = map.getPane(FOG_PANE) ?? map.createPane(FOG_PANE);
    pane.style.zIndex = FOG_PANE_Z_INDEX;
    pane.style.pointerEvents = "none";
    const overlay = L.imageOverlay(first, bounds, {
      pane: FOG_PANE,
      interactive: false,
      className: "wiki-fog-image",
    }).addTo(map);
    overlayRef.current = overlay;
    appliedUrl.current = first;
    return () => {
      overlay.remove();
      overlayRef.current = null;
      appliedUrl.current = null;
    };
  }, [map, bounds, active]);

  // Máscara nueva: se cambia la imagen del overlay que ya existe, sin recrearlo
  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay || !url || appliedUrl.current === url) return;
    overlay.setUrl(url);
    appliedUrl.current = url;
  }, [url]);

  return null;
}
