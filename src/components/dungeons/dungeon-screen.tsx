"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { es } from "@/i18n/es";
import { canPlace, type Tool } from "@/lib/dungeons/editor";
import type { Floor, FloorContent, Rect, RoomType } from "@/lib/dungeons/types";
import { createRoom, deleteRoom, updateRoomRect } from "@/server/actions/dungeons";
import { useMediaQuery } from "../maps/use-media-query";
import { DungeonGridView } from "./dungeon-grid";
import { DungeonSettings, type DungeonInfo } from "./dungeon-settings";
import { FloorSettings } from "./floor-settings";
import { RoomForm } from "./room-form";
import { RoomSheetView } from "./room-sheet";
import { ToolBar } from "./tool-bar";
import { useDungeonRun } from "./use-dungeon-run";
import { useRoomDrag } from "./use-room-drag";

const MIN_CELL = 16;
const MAX_CELL = 48;
const DEFAULT_CELL = 28;
const CELL_STEP = 4;

type Props = {
  dungeon: DungeonInfo;
  floors: Floor[];
  floor: Floor;
  content: FloorContent;
  worldSlug: string;
};

/** Una sala que ya se muestra en su lugar nuevo mientras la acción responde. `base` es dónde estaba en el servidor. */
type Optimistic = { roomId: string; base: Rect; rect: Rect };

const sameRect = (a: Rect, b: Rect) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

// La pantalla de un piso: el plano con zoom y, al lado (abajo en pantallas chicas), la ficha de la sala elegida.
// En modo edición (solo desde `md`) suma la barra de herramientas, los gestos sobre el plano y los ajustes.
export function DungeonScreen({ dungeon, floors, floor, content, worldSlug }: Props) {
  const [cell, setCell] = useState(DEFAULT_CELL);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [wantsEdit, setWantsEdit] = useState(false);
  const [tool, setTool] = useState<Tool>("select");
  const [optimistic, setOptimistic] = useState<Optimistic | null>(null);
  const [creating, setCreating] = useState<Rect | null>(null);
  const { run, error, setError, pending } = useDungeonRun();
  const desktop = useMediaQuery("(min-width: 768px)");
  const editing = wantsEdit && desktop;

  // Cambiar de piso suelta la selección y lo que estaba a medias (el modo edición se queda)
  const [shownFloorId, setShownFloorId] = useState(floor.id);
  if (shownFloorId !== floor.id) {
    setShownFloorId(floor.id);
    setSelectedRoomId(null);
    setOptimistic(null);
    setCreating(null);
  }

  // Lo optimista solo vale mientras el servidor siga con la sala donde estaba: al llegar datos nuevos
  // (o si ya coinciden con lo pedido) deja de aplicarse solo, sin que pueda quedar pegado.
  const rooms = content.rooms.map((room) =>
    optimistic?.roomId === room.id && sameRect(room, optimistic.base)
      ? { ...room, ...optimistic.rect }
      : room,
  );

  const drag = useRoomDrag({
    active: editing,
    tool,
    cols: floor.cols,
    rows: floor.rows,
    cell,
    rooms,
    selectedRoomId,
    onSelect: setSelectedRoomId,
    onCreate: (rect, roomType) => void create(rect, roomType),
    onChangeRect: (roomId, rect) => void changeRect(roomId, rect),
    onErase: (roomId) => void erase(roomId),
    onReject: () => setError(es.dungeons.errors.overlap),
  });

  const create = async (rect: Rect, roomType: RoomType) => {
    setCreating(rect);
    const result = await run(() =>
      createRoom({ worldSlug, floorId: floor.id, ...rect, room_type: roomType }),
    );
    setCreating(null);
    if (result.ok && result.id) setSelectedRoomId(result.id);
  };

  const changeRect = async (roomId: string, rect: Rect) => {
    const base = content.rooms.find((room) => room.id === roomId);
    if (!base) return;
    const previous = optimistic;
    setOptimistic({ roomId, base: { x: base.x, y: base.y, w: base.w, h: base.h }, rect });
    const result = await run(() => updateRoomRect({ worldSlug, roomId, ...rect }));
    // Vuelve a donde estaba (con lo que hubiera de un cambio anterior que todavía no llegó); el error queda a la vista
    if (!result.ok) setOptimistic(previous);
  };

  const erase = async (roomId: string) => {
    const room = content.rooms.find((one) => one.id === roomId);
    if (!room) return;
    const pins = content.pins.filter((pin) => pin.roomId === roomId).length;
    // Sin diálogo propio en el repo (los mapas también usan `confirm`): una sala con pines pide confirmación
    if (
      pins > 0 &&
      !window.confirm(es.dungeons.confirmDeleteRoom(room.name || es.dungeons.defaultRoomName, pins))
    ) {
      return;
    }
    const result = await run(() => deleteRoom({ worldSlug, roomId }));
    if (result.ok && selectedRoomId === roomId) setSelectedRoomId(null);
  };

  const zoom = (delta: number) =>
    setCell((value) => Math.min(MAX_CELL, Math.max(MIN_CELL, value + delta)));
  const button = "border-wiki-border bg-wiki-panel rounded-wiki border p-1 disabled:opacity-40";

  // El gesto en curso manda; si no, la sala que se está creando (ya pedida al servidor)
  const shownRooms = drag.preview
    ? rooms.map((room) =>
        room.id === drag.preview?.roomId ? { ...room, ...drag.preview.rect } : room,
      )
    : rooms;
  const ghost =
    drag.ghost ??
    (creating
      ? { rect: creating, valid: canPlace(creating, rooms, floor.cols, floor.rows) }
      : null);
  const selected = shownRooms.find((room) => room.id === selectedRoomId) ?? null;

  return (
    <div className="flex flex-col gap-3">
      <ToolBar
        editing={editing}
        tool={tool}
        error={error}
        pending={pending}
        onToggleEdit={() => {
          setWantsEdit((value) => !value);
          setError(null);
        }}
        onTool={setTool}
        onDismissError={() => setError(null)}
      />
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
            {/* Los gestos se escuchan en este contenedor (el plano sigue siendo una vista pura) */}
            <div
              data-dungeon-canvas=""
              {...(editing ? drag.handlers : {})}
              style={{ width: "fit-content", touchAction: editing ? "none" : undefined }}
            >
              <DungeonGridView
                floor={floor}
                content={{ ...content, rooms: shownRooms }}
                cell={cell}
                selectedRoomId={selectedRoomId}
                onRoomClick={editing ? undefined : setSelectedRoomId}
                ghost={ghost ?? undefined}
                resizeHandle={editing && tool === "select"}
              />
            </div>
          </div>
          {content.rooms.length === 0 && (
            <p className="text-wiki-muted text-sm">{es.dungeons.noRooms}</p>
          )}
        </div>
        <aside className="border-wiki-border bg-wiki-panel rounded-wiki flex w-full flex-col gap-6 border p-4 lg:w-80 lg:shrink-0">
          {selected ? (
            editing ? (
              <RoomForm key={selected.id} room={selected} worldSlug={worldSlug} />
            ) : (
              <RoomSheetView
                room={selected}
                pins={content.pins.filter((pin) => pin.roomId === selected.id)}
                worldSlug={worldSlug}
              />
            )
          ) : (
            <p className="text-wiki-muted text-sm">{es.dungeons.sheet.none}</p>
          )}
          {editing && (
            <>
              <details open className="flex flex-col gap-3">
                <summary className="cursor-pointer font-bold">
                  {es.dungeons.floorSettings.title}
                </summary>
                <FloorSettings
                  worldSlug={worldSlug}
                  dungeonId={dungeon.id}
                  floors={floors}
                  floor={floor}
                  roomCount={content.rooms.length}
                />
              </details>
              <details className="flex flex-col gap-3">
                <summary className="cursor-pointer font-bold">
                  {es.dungeons.dungeonSettings.title}
                </summary>
                <DungeonSettings worldSlug={worldSlug} dungeon={dungeon} />
              </details>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
