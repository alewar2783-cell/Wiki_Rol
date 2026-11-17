"use client";

import { Dices, Minus, Plus } from "lucide-react";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { es } from "@/i18n/es";
import { canPlace, type Tool } from "@/lib/dungeons/editor";
import { draftOfPin, emptyDraft, normalizeDraft, type PinFields } from "@/lib/dungeons/pin-draft";
import type { DoorKind, Floor, FloorContent, Rect, RoomType } from "@/lib/dungeons/types";
import {
  createRoom,
  deleteDoor,
  deletePin,
  deleteRoom,
  generateRoomContent,
  savePin,
  setDoor,
  updateRoomRect,
} from "@/server/actions/dungeons";
import { useMediaQuery } from "../maps/use-media-query";
import { DoorMenu } from "./door-menu";
import { DungeonGridView } from "./dungeon-grid";
import { DungeonSettings, type DungeonInfo } from "./dungeon-settings";
import { FloorSettings } from "./floor-settings";
import { GenerateDialog } from "./generate-dialog";
import { PinForm } from "./pin-form";
import { RoomForm } from "./room-form";
import { RoomPinsView, RoomSheetView } from "./room-sheet";
import { ToolBar } from "./tool-bar";
import { useDoorPinTools } from "./use-door-pin-tools";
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

/** El formulario de pin abierto: uno nuevo (con su lugar en la sala, o sin lugar fijo) o uno existente. */
type PinEditor =
  | { mode: "new"; roomId: string; dx: number | null; dy: number | null }
  | { mode: "edit"; pinId: string };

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
  const [selectedDoorId, setSelectedDoorId] = useState<string | null>(null);
  const [pinEditor, setPinEditor] = useState<PinEditor | null>(null);
  const [generating, setGenerating] = useState(false);
  const asideRef = useRef<HTMLElement>(null);
  const currentFloorId = useRef(floor.id);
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
    setSelectedDoorId(null);
    setPinEditor(null);
    setGenerating(false);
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

  const tools = useDoorPinTools({
    active: editing,
    tool,
    cell,
    rooms,
    doors: content.doors,
    onDoorCreate: (edge) => void changeDoor(edge, "normal"),
    onDoorOpen: setSelectedDoorId,
    onDoorErase: (doorId) => void removeDoor(doorId),
    onPinNew: (roomId, dx, dy) => openNewPin(roomId, dx, dy),
    onPinOpen: (pinId) => openPin(pinId),
    onPinErase: (pinId) => void removePin(pinId),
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

  // Rellena la sala con contenido generado (la ficha ya pidió confirmación); los errores salen en el aviso de la barra
  const generateRoom = async (roomId: string) => {
    const result = await run(() => generateRoomContent({ worldSlug, roomId }));
    return result.ok;
  };

  // Puertas: poner una en un borde (o cambiarle el tipo si ya hay una: el servidor la reemplaza) y quitarla
  const changeDoor = async (edge: { x: number; y: number; side: "n" | "w" }, kind: DoorKind) => {
    await run(() =>
      setDoor({ worldSlug, floorId: floor.id, x: edge.x, y: edge.y, side: edge.side, kind }),
    );
  };

  const removeDoor = async (doorId: string) => {
    const result = await run(() => deleteDoor({ worldSlug, doorId }));
    if (result.ok && selectedDoorId === doorId) setSelectedDoorId(null);
  };

  // Pines: abrir el formulario (nuevo o de uno existente), guardar y borrar
  const openNewPin = (roomId: string, dx: number | null, dy: number | null) => {
    setSelectedRoomId(roomId);
    setPinEditor({ mode: "new", roomId, dx, dy });
  };

  const openPin = (pinId: string) => {
    const pin = content.pins.find((one) => one.id === pinId);
    if (!pin) return;
    setSelectedRoomId(pin.roomId);
    setPinEditor({ mode: "edit", pinId });
  };

  const removePin = async (pinId: string) => {
    const result = await run(() => deletePin({ worldSlug, pinId }));
    if (result.ok && pinEditor?.mode === "edit" && pinEditor.pinId === pinId) setPinEditor(null);
  };

  const saveEditorPin = async (editor: PinEditor, roomId: string, fields: PinFields) => {
    const pinId = editor.mode === "edit" ? editor.pinId : undefined;
    const result = await run(() =>
      savePin({ worldSlug, roomId, ...(pinId ? { pinId } : {}), ...fields }),
    );
    if (result.ok) setPinEditor(null);
    return result.ok;
  };

  useEffect(() => {
    currentFloorId.current = floor.id;
  }, [floor.id]);

  // Generar reemplaza todo el contenido del piso: nada de lo que estaba elegido o a medias sigue existiendo
  const afterGenerate = (generatedFloorId: string) => {
    // Una respuesta tardía de otro piso no toca la selección del piso que se está mirando
    if (generatedFloorId !== currentFloorId.current) return;
    setSelectedRoomId(null);
    setOptimistic(null);
    setCreating(null);
    setSelectedDoorId(null);
    setPinEditor(null);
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
  const selectedDoor = content.doors.find((door) => door.id === selectedDoorId) ?? null;

  // Lo que abre el formulario de pin: el pin que se edita o la sala donde cae uno nuevo (si todavía existen)
  const editedPin =
    pinEditor?.mode === "edit"
      ? (content.pins.find((pin) => pin.id === pinEditor.pinId) ?? null)
      : null;
  const pinFormRoomId =
    pinEditor?.mode === "new"
      ? (content.rooms.find((room) => room.id === pinEditor.roomId)?.id ?? null)
      : (editedPin?.roomId ?? null);
  // Destinos posibles de una escalera: los otros pisos de la mazmorra
  const otherFloors = floors.filter((one) => one.id !== floor.id);
  const showPinForm = editing && pinEditor !== null && pinFormRoomId !== null;

  // En pantallas angostas el panel queda debajo del plano: al abrir un formulario se lo trae a la vista
  const panelKey = `${showPinForm ? JSON.stringify(pinEditor) : ""}|${selectedDoor?.id ?? ""}`;
  useEffect(() => {
    if (panelKey !== "|") asideRef.current?.scrollIntoView({ block: "nearest" });
  }, [panelKey]);

  // El mismo gesto de teclado que el toque: con Borrar quita el pin o la puerta, si no lo abre
  const activatePin = (pinId: string) =>
    tool === "erase" ? void removePin(pinId) : openPin(pinId);
  const activateDoor = (doorId: string) =>
    tool === "erase" ? void removeDoor(doorId) : setSelectedDoorId(doorId);

  // Los gestos de salas y las herramientas de puerta y pin comparten el contenedor del plano
  const handlers = {
    ...drag.handlers,
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (!tools.handlers.onPointerDown(event)) drag.handlers.onPointerDown(event);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      tools.handlers.onPointerMove(event);
      drag.handlers.onPointerMove(event);
    },
    onPointerLeave: tools.handlers.onPointerLeave,
  };

  return (
    <div className="flex flex-col gap-3">
      <ToolBar
        editing={editing}
        tool={tool}
        error={error}
        pending={pending}
        onToggleEdit={() => {
          setWantsEdit((value) => !value);
          setSelectedDoorId(null);
          setPinEditor(null);
          setGenerating(false);
          setError(null);
        }}
        onTool={(next) => {
          setTool(next);
          setSelectedDoorId(null);
        }}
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
              {...(editing ? handlers : {})}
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
                editing={editing}
                edgeHighlight={tools.edgeHighlight}
                selectedDoorId={editing ? selectedDoorId : null}
                onPinActivate={editing ? activatePin : undefined}
                onDoorActivate={editing ? activateDoor : undefined}
              />
            </div>
          </div>
          {content.rooms.length === 0 && (
            <p className="text-wiki-muted text-sm">{es.dungeons.noRooms}</p>
          )}
        </div>
        <aside
          ref={asideRef}
          className="border-wiki-border bg-wiki-panel rounded-wiki flex w-full flex-col gap-6 border p-4 lg:w-80 lg:shrink-0"
        >
          {editing && selectedDoor && (
            <DoorMenu
              kind={selectedDoor.kind}
              pending={pending}
              onKind={(kind) => {
                if (kind !== selectedDoor.kind) void changeDoor(selectedDoor, kind);
              }}
              onDelete={() => void removeDoor(selectedDoor.id)}
              onClose={() => setSelectedDoorId(null)}
            />
          )}
          {showPinForm && pinEditor && pinFormRoomId && (
            <PinForm
              key={
                pinEditor.mode === "edit"
                  ? pinEditor.pinId
                  : `${pinEditor.roomId}:${pinEditor.dx}:${pinEditor.dy}`
              }
              worldSlug={worldSlug}
              floors={otherFloors}
              initial={
                editedPin ? normalizeDraft(draftOfPin(editedPin), otherFloors) : emptyDraft()
              }
              place={
                editedPin
                  ? { dx: editedPin.dx, dy: editedPin.dy }
                  : pinEditor.mode === "new"
                    ? { dx: pinEditor.dx, dy: pinEditor.dy }
                    : { dx: null, dy: null }
              }
              isNew={pinEditor.mode === "new"}
              pending={pending}
              onSave={(fields) => saveEditorPin(pinEditor, pinFormRoomId, fields)}
              onDelete={() => editedPin && void removePin(editedPin.id)}
              onCancel={() => setPinEditor(null)}
            />
          )}
          {selected ? (
            editing ? (
              <>
                <RoomForm
                  key={selected.id}
                  room={selected}
                  worldSlug={worldSlug}
                  pinCount={content.pins.filter((pin) => pin.roomId === selected.id).length}
                  pending={pending}
                  onGenerate={() => generateRoom(selected.id)}
                />
                <RoomPinsView
                  pins={content.pins.filter((pin) => pin.roomId === selected.id)}
                  worldSlug={worldSlug}
                  onEditPin={openPin}
                  onAddUnplaced={() => openNewPin(selected.id, null, null)}
                />
              </>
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
              {generating ? (
                <GenerateDialog
                  key={floor.id}
                  worldSlug={worldSlug}
                  floorId={floor.id}
                  floorIsEmpty={content.rooms.length === 0}
                  onClose={() => setGenerating(false)}
                  onGenerated={afterGenerate}
                />
              ) : (
                <button
                  type="button"
                  data-generate-open=""
                  onClick={() => setGenerating(true)}
                  className="border-wiki-border bg-wiki-bg hover:bg-wiki-canvas rounded-wiki inline-flex items-center gap-1 self-start border px-2 py-1 text-sm"
                >
                  <Dices size={14} aria-hidden /> {es.dungeons.generate.open}
                </button>
              )}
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
