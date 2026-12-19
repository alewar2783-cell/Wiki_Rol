"use client";

import { ArrowSquareOutIcon } from "@/components/icons/arrow-square-out";
import { MapPinLineIcon } from "@/components/icons/map-pin-line";
import Link from "next/link";
import { useEffect, useState } from "react";
import { es } from "@/i18n/es";
import type { MapData } from "@/lib/maps/types";
import { loadMapEmbed } from "@/server/actions/maps";
import type { FogViewer } from "@/server/queries/map-fog";
import type { FogRender } from "./fog-state";
import { MapViewer } from "./map-viewer";
import { useFogLive, useFogRender } from "./use-fog-live";

export const MAP_EMBED_HEIGHT = "360px";

export type MapEmbedState =
  { status: "loading" } | { status: "unavailable" } | { status: "ready"; data: MapData };

type ViewProps = {
  state: MapEmbedState;
  worldSlug: string;
  mapId: string;
  /** Alto del visor (cualquier valor de CSS). */
  height?: string;
  /** Niebla de guerra (F9b); sin ella el mapa se ve entero. */
  fog?: FogRender;
};

// Solo dibuja el bloque «Mapa» según su estado (se prueba sin red ni Leaflet). Un mapa que quien
// mira no puede ver se muestra igual que uno borrado: «Mapa no disponible», sin nombre ni id.
export function MapEmbedView({
  state,
  worldSlug,
  mapId,
  height = MAP_EMBED_HEIGHT,
  fog,
}: ViewProps) {
  if (state.status === "loading") {
    return <p className="text-wiki-muted p-3 text-sm">{es.mentions.previewLoading}</p>;
  }
  if (state.status === "unavailable") {
    return (
      <p className="border-wiki-border text-wiki-muted rounded-wiki flex items-center gap-2 border border-dashed p-3 text-sm">
        <MapPinLineIcon size={14} aria-hidden="true" /> {es.maps.unavailable}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <MapViewer data={state.data} worldSlug={worldSlug} height={height} fog={fog} />
      <Link
        href={`/w/${worldSlug}/mapas/${mapId}`}
        className="border-wiki-border bg-wiki-panel text-wiki-link rounded-wiki flex items-center gap-1 self-start border px-2 py-1 text-sm hover:underline"
      >
        <ArrowSquareOutIcon size={14} aria-hidden="true" /> {es.maps.openMap}
      </Link>
    </div>
  );
}

type Fetched = { key: string; result: { data: MapData; fog: FogViewer } | null };

// El mapa ya cargado, con su niebla al día en tiempo real (un hook por bloque, solo cuando hay mapa).
function LiveMapEmbed({
  worldSlug,
  mapId,
  height,
  data,
  initialFog,
}: {
  worldSlug: string;
  mapId: string;
  height?: string;
  data: MapData;
  initialFog: FogViewer;
}) {
  const { view } = useFogLive({ worldSlug, mapId, initial: initialFog });
  const fog = useFogRender(view.fog);
  return (
    <MapEmbedView
      state={{ status: "ready", data }}
      worldSlug={worldSlug}
      mapId={mapId}
      height={height}
      fog={fog}
    />
  );
}

// Bloque «Mapa» de una página: pide el mapa al servidor con la sesión de quien lee (si no lo ve, o
// si ya no existe, llega null) y lo dibuja en solo lectura. Leaflet sigue cargándose solo en el
// navegador: lo hace `MapViewer` con `next/dynamic`. Cada bloque tiene su propio contenedor.
export function MapEmbed({
  worldSlug,
  mapId,
  height,
}: {
  worldSlug: string;
  mapId: string;
  height?: string;
}) {
  const key = `${worldSlug}/${mapId}`;
  const [fetched, setFetched] = useState<Fetched | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadMapEmbed(worldSlug, mapId)
      .catch(() => null)
      .then((result) => {
        if (!cancelled) setFetched({ key, result });
      });
    return () => {
      cancelled = true;
    };
  }, [worldSlug, mapId, key]);

  // Si cambió el mapa, lo guardado es de otro: se vuelve a «cargando» sin esperar al efecto
  if (fetched?.key === key && fetched.result) {
    return (
      <LiveMapEmbed
        worldSlug={worldSlug}
        mapId={mapId}
        height={height}
        data={fetched.result.data}
        initialFog={fetched.result.fog}
      />
    );
  }
  const state: MapEmbedState =
    fetched?.key !== key ? { status: "loading" } : { status: "unavailable" };

  return <MapEmbedView state={state} worldSlug={worldSlug} mapId={mapId} height={height} />;
}
