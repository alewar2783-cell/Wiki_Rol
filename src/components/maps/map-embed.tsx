"use client";

import { ExternalLink, MapPinOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { es } from "@/i18n/es";
import type { MapData } from "@/lib/maps/types";
import { loadMapEmbed } from "@/server/actions/maps";
import { MapViewer } from "./map-viewer";

export const MAP_EMBED_HEIGHT = "360px";

export type MapEmbedState =
  { status: "loading" } | { status: "unavailable" } | { status: "ready"; data: MapData };

type ViewProps = {
  state: MapEmbedState;
  worldSlug: string;
  mapId: string;
  /** Alto del visor (cualquier valor de CSS). */
  height?: string;
};

// Solo dibuja el bloque «Mapa» según su estado (se prueba sin red ni Leaflet). Un mapa que quien
// mira no puede ver se muestra igual que uno borrado: «Mapa no disponible», sin nombre ni id.
export function MapEmbedView({ state, worldSlug, mapId, height = MAP_EMBED_HEIGHT }: ViewProps) {
  if (state.status === "loading") {
    return <p className="text-wiki-muted p-3 text-sm">{es.mentions.previewLoading}</p>;
  }
  if (state.status === "unavailable") {
    return (
      <p className="border-wiki-border text-wiki-muted rounded-wiki flex items-center gap-2 border border-dashed p-3 text-sm">
        <MapPinOff size={14} aria-hidden="true" /> {es.maps.unavailable}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <MapViewer data={state.data} worldSlug={worldSlug} height={height} />
      <Link
        href={`/w/${worldSlug}/mapas/${mapId}`}
        className="border-wiki-border bg-wiki-panel text-wiki-link rounded-wiki flex items-center gap-1 self-start border px-2 py-1 text-sm hover:underline"
      >
        <ExternalLink size={14} aria-hidden="true" /> {es.maps.openMap}
      </Link>
    </div>
  );
}

type Fetched = { key: string; data: MapData | null };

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
    // (la niebla que viene con el mapa la usa el visor a partir de la Task 5 de F9b)
    loadMapEmbed(worldSlug, mapId)
      .then((result) => result?.data ?? null)
      .catch(() => null)
      .then((data) => {
        if (!cancelled) setFetched({ key, data });
      });
    return () => {
      cancelled = true;
    };
  }, [worldSlug, mapId, key]);

  // Si cambió el mapa, lo guardado es de otro: se vuelve a «cargando» sin esperar al efecto
  const state: MapEmbedState =
    fetched?.key !== key
      ? { status: "loading" }
      : fetched.data
        ? { status: "ready", data: fetched.data }
        : { status: "unavailable" };

  return <MapEmbedView state={state} worldSlug={worldSlug} mapId={mapId} height={height} />;
}
