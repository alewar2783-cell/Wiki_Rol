"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { es } from "@/i18n/es";
import type { Floor, FloorContent } from "@/lib/dungeons/types";
import { DungeonGridView } from "./dungeon-grid";
import { RoomSheetView } from "./room-sheet";

const MIN_CELL = 16;
const MAX_CELL = 48;
const DEFAULT_CELL = 28;
const CELL_STEP = 4;

type Props = { floor: Floor; content: FloorContent; worldSlug: string };

// La pantalla de un piso: el plano con zoom, y al lado (abajo en pantallas chicas) la ficha de la sala elegida.
// Hoy es de solo lectura; el editor se suma acá.
export function DungeonScreen({ floor, content, worldSlug }: Props) {
  const [cell, setCell] = useState(DEFAULT_CELL);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const selected = content.rooms.find((room) => room.id === selectedRoomId) ?? null;

  const zoom = (delta: number) =>
    setCell((value) => Math.min(MAX_CELL, Math.max(MIN_CELL, value + delta)));
  const button = "border-wiki-border bg-wiki-panel rounded-wiki border p-1 disabled:opacity-40";

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={button}
            aria-label={es.dungeons.zoomOut}
            disabled={cell <= MIN_CELL}
            onClick={() => zoom(-CELL_STEP)}
          >
            <Minus size={16} aria-hidden />
          </button>
          <button
            type="button"
            className={button}
            aria-label={es.dungeons.zoomIn}
            disabled={cell >= MAX_CELL}
            onClick={() => zoom(CELL_STEP)}
          >
            <Plus size={16} aria-hidden />
          </button>
          <span className="text-wiki-muted text-xs">{es.dungeons.zoomLevel(cell)}</span>
        </div>
        <div className="border-wiki-border max-h-[70vh] overflow-auto border">
          <DungeonGridView
            floor={floor}
            content={content}
            cell={cell}
            selectedRoomId={selectedRoomId}
            onRoomClick={setSelectedRoomId}
          />
        </div>
        {content.rooms.length === 0 && (
          <p className="text-wiki-muted text-sm">{es.dungeons.noRooms}</p>
        )}
      </div>
      <aside className="border-wiki-border bg-wiki-panel rounded-wiki w-full border p-4 lg:w-80 lg:shrink-0">
        {selected ? (
          <RoomSheetView
            room={selected}
            pins={content.pins.filter((pin) => pin.roomId === selected.id)}
            worldSlug={worldSlug}
          />
        ) : (
          <p className="text-wiki-muted text-sm">{es.dungeons.sheet.none}</p>
        )}
      </aside>
    </div>
  );
}
