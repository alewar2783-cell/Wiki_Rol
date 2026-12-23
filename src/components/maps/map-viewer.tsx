"use client";

import { ArrowLeftIcon } from "@/components/icons/arrow-left";
import dynamic from "next/dynamic";
import Link from "next/link";
import { es } from "@/i18n/es";
import type { MapData } from "@/lib/maps/types";
import type { MapEditorHandlers } from "@/lib/maps/viewer";
import type { FogRender } from "./fog-state";
import type { FogPaintHandlers } from "./fog-tools";

export type { MapEditorHandlers } from "@/lib/maps/viewer";

// Leaflet toca `window` al importarse: el canvas se carga solo en el navegador. Este archivo no
// importa Leaflet, así que se puede usar desde el servidor sin romper el render.
const MapCanvas = dynamic(() => import("./map-canvas").then((module) => module.MapCanvas), {
  ssr: false,
  loading: () => <div aria-busy="true" className="bg-wiki-canvas h-full w-full animate-pulse" />,
});

export const DEFAULT_MAP_HEIGHT = "calc(100dvh - 12rem)";

type Props = {
  data: MapData;
  worldSlug: string;
  /** Si se llegó desde otro mapa (`?desde=`): muestra «Volver a …». */
  backTo?: { mapId: string; name: string };
  /** Alto del mapa (cualquier valor de CSS). */
  height?: string;
  /** Sin recuadro: cuando el mapa ocupa todo el panel. */
  frameless?: boolean;
  /** Modo edición (Tarea 8). Sin él, el mapa es de solo lectura. */
  editor?: MapEditorHandlers;
  /** Niebla de guerra (F9b); sin ella el mapa se ve entero. */
  fog?: FogRender;
  /** Modo «Niebla» del GM (F9b): el puntero pinta. */
  paint?: FogPaintHandlers;
};

// El mapa interactivo: imagen base, capas que se encienden y apagan, y pines. Un mapa sin capas ni
// pines es solo la imagen.
export function MapViewer({
  data,
  worldSlug,
  backTo,
  height = DEFAULT_MAP_HEIGHT,
  frameless = false,
  editor,
  fog,
  paint,
}: Props) {
  return (
    <div
      className={`relative isolate overflow-hidden ${
        frameless ? "" : "border-wiki-border rounded-wiki border"
      }`}
      style={{ height }}
    >
      <MapCanvas data={data} worldSlug={worldSlug} editor={editor} fog={fog} paint={paint} />
      {backTo && (
        <Link
          href={`/w/${worldSlug}/mapas/${backTo.mapId}`}
          className="border-wiki-border bg-wiki-panel text-wiki-link rounded-wiki absolute top-2 left-1/2 z-[1000] flex max-w-[60%] -translate-x-1/2 items-center gap-1 border px-2 py-1 text-sm shadow-md hover:underline"
        >
          <ArrowLeftIcon size={14} className="shrink-0" />
          <span className="truncate">{es.maps.backTo(backTo.name)}</span>
        </Link>
      )}
    </div>
  );
}
