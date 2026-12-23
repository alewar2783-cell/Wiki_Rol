"use client";

import { ArrowSquareOutIcon } from "@/components/icons/arrow-square-out";
import { DoorIcon } from "@/components/icons/door";
import Link from "next/link";
import { useEffect, useState } from "react";
import { es } from "@/i18n/es";
import { esDungeons } from "@/i18n/dungeons";
import type { Floor, FloorContent } from "@/lib/dungeons/types";
import { loadDungeonEmbed } from "@/server/actions/dungeons";
import { DungeonGridView } from "./dungeon-grid";

export const DUNGEON_EMBED_HEIGHT = "360px";
/** Lado de una casilla en el bloque: el plano es más grande que la caja y se desplaza dentro de ella. */
const EMBED_CELL = 24;

export type DungeonEmbedData = { name: string; floor: Floor; content: FloorContent };

export type DungeonEmbedState =
  { status: "loading" } | { status: "unavailable" } | { status: "ready"; data: DungeonEmbedData };

// Solo dibuja el bloque «Mazmorra» según su estado (se prueba sin red). Una mazmorra que quien mira no puede
// ver (todo jugador) se muestra igual que una borrada: «Mazmorra no disponible», sin nombre ni id.
export function DungeonEmbedView({
  state,
  worldSlug,
  dungeonId,
}: {
  state: DungeonEmbedState;
  worldSlug: string;
  dungeonId: string;
}) {
  if (state.status === "loading") {
    return <p className="text-wiki-muted p-3 text-sm">{es.mentions.previewLoading}</p>;
  }
  if (state.status === "unavailable") {
    return (
      <p className="border-wiki-border text-wiki-muted rounded-wiki flex items-center gap-2 border border-dashed p-3 text-sm">
        <DoorIcon size={14} aria-hidden="true" /> {esDungeons.unavailable}
      </p>
    );
  }
  const { name, floor, content } = state.data;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-bold">{name}</p>
      <div
        className="border-wiki-border bg-wiki-panel rounded-wiki overflow-auto border"
        style={{ height: DUNGEON_EMBED_HEIGHT }}
      >
        {/* Solo lectura: sin selección, sin edición y con las escaleras sin enlace (no navegan dentro de la página) */}
        <DungeonGridView
          floor={floor}
          content={content}
          cell={EMBED_CELL}
          selectedRoomId={null}
          stairLinks={false}
        />
      </div>
      <Link
        href={`/w/${worldSlug}/mazmorras/${dungeonId}`}
        className="border-wiki-border bg-wiki-panel text-wiki-link rounded-wiki flex items-center gap-1 self-start border px-2 py-1 text-sm hover:underline"
      >
        <ArrowSquareOutIcon size={14} aria-hidden="true" /> {esDungeons.openDungeon}
      </Link>
    </div>
  );
}

type Fetched = { key: string; result: DungeonEmbedData | null };

// Bloque «Mazmorra» de una página: pide la mazmorra al servidor con la sesión de quien lee (si no es el GM, o si
// ya no existe, llega null) y dibuja su primer piso en solo lectura.
export function DungeonEmbed({ worldSlug, dungeonId }: { worldSlug: string; dungeonId: string }) {
  const key = `${worldSlug}/${dungeonId}`;
  const [fetched, setFetched] = useState<Fetched | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadDungeonEmbed(worldSlug, dungeonId)
      .catch(() => null)
      .then((result) => {
        if (!cancelled) setFetched({ key, result });
      });
    return () => {
      cancelled = true;
    };
  }, [worldSlug, dungeonId, key]);

  // Si cambió la mazmorra, lo guardado es de otra: se vuelve a «cargando» sin esperar al efecto
  const state: DungeonEmbedState =
    fetched?.key !== key
      ? { status: "loading" }
      : fetched.result
        ? { status: "ready", data: fetched.result }
        : { status: "unavailable" };

  return <DungeonEmbedView state={state} worldSlug={worldSlug} dungeonId={dungeonId} />;
}
