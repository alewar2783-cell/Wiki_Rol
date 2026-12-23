"use client";

import { type PointerEvent, useEffect, useRef, useState } from "react";
import { esDungeons } from "@/i18n/dungeons";
import { canPlace, type Tool } from "@/lib/dungeons/editor";
import type { PinFields } from "@/lib/dungeons/pin-draft";
import type { PlayInfo } from "@/lib/dungeons/play-types";
import { partyPlace, playCounts, roomDoors } from "@/lib/dungeons/play-view";
import { roomHasAnything } from "@/lib/dungeons/room-has-content";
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
import { DirectToolsView } from "./direct-tools";
import { DoorMenu } from "./door-menu";
import { DungeonGridView } from "./dungeon-grid";
import type { DungeonInfo } from "./dungeon-settings";
import { EditExtras } from "./edit-extras";
import { ModeCapsule } from "./mode-capsule";
import { PinEditorPanel, type PinEditor } from "./pin-editor-panel";
import { PlayPanelView } from "./play-panel";
import { RoomFight } from "./room-fight";
import { RoomForm } from "./room-form";
import { RoomPlayView } from "./room-play";
import { DungeonClockPanel } from "./dungeon-clock";
import { TrapRolls } from "./trap-rolls";
import { RoomPinsView, RoomSheetView } from "./room-sheet";
import { TapRevealView } from "./tap-reveal";
import { ToolBar } from "./tool-bar";
import { TokenPanelView } from "./token-panel";
import { UnsavedRoomsView } from "./unsaved-rooms";
import { useDoorPinTools } from "./use-door-pin-tools";
import { useDirectMode } from "./use-direct-mode";
import { useDungeonRun } from "./use-dungeon-run";
import { useRoomDrag } from "./use-room-drag";
import { useRoomDrafts } from "./use-room-drafts";
import { DEFAULT_CELL, MAX_CELL, MIN_CELL, ZoomBar } from "./zoom-bar";

type Props = {
  dungeon: DungeonInfo;
  floors: Floor[];
  floor: Floor;
  content: FloorContent;
  worldSlug: string;
  /** La partida en curso con el estado de esta mazmorra para dirigir; `null` si no hay partida en curso. */
  play: PlayInfo;
  /** El mundo usa el combate de Rolleandou: las salas se pueden pelear y simular. */
  combat: boolean;
  /** La sala que se muestra al llegar (de vuelta de una pelea): directo a «Dirigir». */
  initialRoomId?: string | null | undefined;
};

/** Mirar, editar el plano o dirigir la partida: los dos últimos son excluyentes. */
type Mode = "view" | "edit" | "direct";

/** Una sala que ya se muestra en su lugar nuevo mientras la acción responde. `base` es dónde estaba en el servidor. */
type Optimistic = { roomId: string; base: Rect; rect: Rect };

const sameRect = (a: Rect, b: Rect) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

// La pantalla de un piso: el plano a todo el panel y, al lado (abajo en pantallas chicas), la ficha de la sala elegida.
// Abajo, la cápsula con los tres modos: Ver, Editar y Dirigir.
// En modo edición (solo desde `md`) suma la barra de herramientas, los gestos sobre el plano y los ajustes.
// En modo Dirigir dibuja encima el estado de la partida en curso y deja cambiarlo: desde la ficha de la sala en cualquier
// pantalla y, desde `md`, también con herramientas sobre el plano.
export function DungeonScreen({
  dungeon,
  floors,
  floor,
  content,
  worldSlug,
  play,
  combat,
  initialRoomId = null,
}: Props) {
  const [cell, setCell] = useState(DEFAULT_CELL);
  const [selectedRoomId, setSelectedRoomId] = useState(initialRoomId);
  const [mode, setMode] = useState<Mode>(initialRoomId && play ? "direct" : "view");
  const [tool, setTool] = useState<Tool>("select");
  const [optimistic, setOptimistic] = useState<Optimistic | null>(null);
  const [creating, setCreating] = useState<Rect | null>(null);
  const [selectedDoorId, setSelectedDoorId] = useState<string | null>(null);
  const [pinEditor, setPinEditor] = useState<PinEditor | null>(null);
  const [generating, setGenerating] = useState(false);
  const asideRef = useRef<HTMLElement>(null);
  const roomPlayRef = useRef<HTMLDivElement>(null);
  const drafts = useRoomDrafts(worldSlug, content.rooms);
  const currentFloorId = useRef(floor.id);
  const { run, error, setError, pending } = useDungeonRun();
  const desktop = useMediaQuery("(min-width: 768px)");
  const editing = mode === "edit" && desktop;
  const directing = mode === "direct";
  // Las herramientas sobre el plano piden pantalla grande (como editar) y una partida en curso
  const canDirect = directing && desktop && play !== null;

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
    onReject: () => setError(esDungeons.errors.overlap),
  });

  const direct = useDirectMode({
    worldSlug,
    dungeonId: dungeon.id,
    floor,
    floors,
    rooms,
    doors: content.doors,
    play,
    canDirect,
    cell,
    setError,
    onSelectRoom: setSelectedRoomId,
  });
  const { playRun, playTools, fogPaint, paintActive, shownPlay } = direct;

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
    // Sin diálogo propio en el repo (los mapas también usan `confirm`): una sala con algo escrito o puesto pide
    // confirmación
    if (
      roomHasAnything(room, pins) &&
      !window.confirm(esDungeons.confirmDeleteRoom(room.name || esDungeons.defaultRoomName, pins))
    ) {
      return;
    }
    const result = await run(() => deleteRoom({ worldSlug, roomId }));
    if (!result.ok) return;
    drafts.forget(roomId);
    if (selectedRoomId === roomId) setSelectedRoomId(null);
  };

  // Rellena la sala con contenido generado (la ficha ya pidió confirmación); los errores salen en el aviso de la barra
  const generateRoom = async (roomId: string) => {
    const result = await run(() => generateRoomContent({ worldSlug, roomId }));
    if (result.ok) drafts.generated(roomId);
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
    for (const room of content.rooms) drafts.forget(room.id);
    setSelectedRoomId(null);
    setOptimistic(null);
    setCreating(null);
    setSelectedDoorId(null);
    setPinEditor(null);
  };

  // Editar y Dirigir son excluyentes: al cambiar de modo se suelta lo que el anterior tenía a medias
  const switchMode = (next: Mode) => {
    setMode(next);
    setSelectedDoorId(null);
    setPinEditor(null);
    setGenerating(false);
    setError(null);
  };

  const zoom = (delta: number) =>
    setCell((value) => Math.min(MAX_CELL, Math.max(MIN_CELL, value + delta)));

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

  // En el celular la ficha queda debajo del plano: al tocar una sala se traen a la vista sus botones
  const phoneRoomId = directing && play && !desktop ? selectedRoomId : null;
  useEffect(() => {
    if (phoneRoomId) roomPlayRef.current?.scrollIntoView({ block: "nearest" });
  }, [phoneRoomId]);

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

  // Sin nada que mostrar al lado, el plano se queda con todo el ancho
  const withAside =
    editing || directing || selected !== null || drafts.failed.length > 0 || !!direct.tokenPanel;

  return (
    <div
      data-mode={directing ? "direct" : editing ? "edit" : "view"}
      className="relative flex min-h-0 flex-1 flex-col"
    >
      <ToolBar
        editing={editing}
        tool={tool}
        error={error}
        pending={pending || drafts.saving || playRun.anyPending || fogPaint.saving}
        lead={
          <>
            <ZoomBar cell={cell} onZoom={zoom} />
            {!withAside && <p className="text-wiki-muted text-xs">{esDungeons.sheet.none}</p>}
          </>
        }
        directTools={
          directing && play ? <DirectToolsView direct={direct} tools={canDirect} /> : null
        }
        onTool={(next) => {
          setTool(next);
          setSelectedDoorId(null);
        }}
        onDismissError={() => setError(null)}
      />
      <div className="border-wiki-border flex min-h-0 flex-1 scroll-pb-20 flex-col overflow-y-auto border-t pane-lg:flex-row pane-lg:overflow-hidden">
        <div
          className={`relative min-w-0 ${
            withAside
              ? "h-[70%] min-h-60 shrink-0 pane-lg:h-auto pane-lg:min-h-0 pane-lg:flex-1 pane-lg:shrink"
              : "min-h-0 flex-1"
          }`}
        >
          <div className="absolute inset-0 overflow-auto p-3 pb-20">
            {/* Los gestos se escuchan en este contenedor (el plano sigue siendo una vista pura) */}
            <div
              data-dungeon-canvas=""
              {...(editing ? handlers : direct.canvasHandlers)}
              style={{
                width: "fit-content",
                margin: "0 auto",
                // Con el pincel (como al editar) el plano no se desplaza con el dedo: el gesto pinta
                touchAction: editing || paintActive ? "none" : undefined,
              }}
            >
              <DungeonGridView
                floor={floor}
                content={{ ...content, rooms: shownRooms }}
                cell={cell}
                selectedRoomId={selectedRoomId}
                onRoomClick={
                  editing || paintActive
                    ? undefined
                    : directing
                      ? direct.roomClick
                      : setSelectedRoomId
                }
                ghost={ghost ?? undefined}
                resizeHandle={editing && tool === "select"}
                editing={editing}
                edgeHighlight={tools.edgeHighlight}
                selectedDoorId={editing ? selectedDoorId : null}
                onPinActivate={editing ? activatePin : undefined}
                onDoorActivate={editing ? activateDoor : undefined}
                play={directing && play ? shownPlay : undefined}
                roomToggle={canDirect && direct.directTool === "reveal"}
                onDoorClick={
                  canDirect && direct.directTool === "door" ? direct.doorClick : undefined
                }
                onPinClick={
                  canDirect && direct.directTool === "pin"
                    ? (id) => void playRun.togglePin(id)
                    : undefined
                }
                onPartyPointerDown={
                  canDirect && direct.directTool === "party"
                    ? playTools.onPartyPointerDown
                    : undefined
                }
                partyAt={playTools.partyAt}
                fog={
                  directing && play
                    ? { cells: fogPaint.cells, previewRect: fogPaint.previewRect }
                    : undefined
                }
                tokens={direct.tokenLayer}
              />
            </div>
            {content.rooms.length === 0 && (
              <p className="text-wiki-muted mt-2 text-center text-sm">{esDungeons.noRooms}</p>
            )}
          </div>
        </div>
        {withAside && (
          <aside
            ref={asideRef}
            className="border-wiki-border bg-wiki-panel flex w-full shrink-0 flex-col gap-6 border-t p-4 pb-20 pane-lg:w-80 pane-lg:overflow-y-auto pane-lg:border-t-0 pane-lg:border-l"
          >
            <UnsavedRoomsView rooms={drafts.failed} saving={drafts.saving} onRetry={drafts.retry} />
            {directing && play && selected && (
              <div ref={roomPlayRef} className="flex flex-col gap-6">
                <RoomPlayView
                  room={selected}
                  doors={roomDoors(selected, rooms, content.doors)}
                  pins={content.pins.filter((pin) => pin.roomId === selected.id)}
                  state={shownPlay}
                  revealOnEnter={playRun.revealOnEnter}
                  busy={direct.floorBusy}
                  onToggleRoom={() => void playRun.toggleRoom(selected.id)}
                  onBringParty={() => void playRun.moveParty(selected.id)}
                  onRevealOnEnter={playRun.setRevealOnEnter}
                  onDoor={direct.doorClick}
                  onPin={(pinId) => void playRun.togglePin(pinId)}
                  onRevealPin={(pinId, revealed) => void playRun.revealPin(pinId, revealed)}
                />
                <TrapRolls
                  worldSlug={worldSlug}
                  pins={content.pins.filter((pin) => pin.roomId === selected.id)}
                />
              </div>
            )}
            {directing && (
              <PlayPanelView
                playthroughName={play?.playthroughName ?? null}
                counts={playCounts(content, shownPlay)}
                place={partyPlace(rooms, shownPlay.party)}
                canChange={canDirect}
                revealOnEnter={playRun.revealOnEnter}
                revealToggle={direct.directTool === "party"}
                floorBusy={direct.floorBusy}
                hideBusy={direct.hideBusy}
                partyBusy={playRun.pending.party > 0}
                readFailed={playRun.readFailed}
                onRevealOnEnter={playRun.setRevealOnEnter}
                onRevealFloor={direct.revealFloor}
                onHideFloor={() => void direct.hideFloor()}
                onRemoveParty={() => void playRun.moveParty(null)}
              />
            )}
            {directing && play && (
              <DungeonClockPanel worldSlug={worldSlug} dungeonId={dungeon.id} clock={play.clock} />
            )}
            {direct.tokenPanel && <TokenPanelView {...direct.tokenPanel} />}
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
              <PinEditorPanel
                editor={pinEditor}
                roomId={pinFormRoomId}
                pin={editedPin}
                worldSlug={worldSlug}
                withBeasts={combat}
                otherFloors={otherFloors}
                pending={pending}
                onSave={saveEditorPin}
                onDelete={(pinId) => void removePin(pinId)}
                onCancel={() => setPinEditor(null)}
              />
            )}
            {selected &&
              (editing ? (
                <>
                  <RoomForm
                    key={selected.id}
                    room={selected}
                    values={drafts.valuesOf(selected)}
                    pinCount={content.pins.filter((pin) => pin.roomId === selected.id).length}
                    pending={pending}
                    onEdit={(field, value) => drafts.edit(selected, field, value)}
                    onSave={(field, value) => void drafts.save(selected, { [field]: value })}
                    onGenerate={() => void generateRoom(selected.id)}
                  />
                  <RoomPinsView
                    pins={content.pins.filter((pin) => pin.roomId === selected.id)}
                    worldSlug={worldSlug}
                    onEditPin={openPin}
                    onAddUnplaced={() => openNewPin(selected.id, null, null)}
                  />
                </>
              ) : (
                <>
                  {combat && (
                    <RoomFight
                      key={selected.id}
                      worldSlug={worldSlug}
                      roomId={selected.id}
                      pins={content.pins.filter((pin) => pin.roomId === selected.id)}
                      states={shownPlay.pins}
                      canFight={play !== null}
                    />
                  )}
                  <RoomSheetView
                    room={selected}
                    pins={content.pins.filter((pin) => pin.roomId === selected.id)}
                    worldSlug={worldSlug}
                  />
                </>
              ))}
            {canDirect && (
              <TapRevealView
                active={direct.directTool === "reveal"}
                onToggle={direct.toggleTapReveal}
              />
            )}
            {editing && (
              <EditExtras
                worldSlug={worldSlug}
                dungeon={dungeon}
                floors={floors}
                floor={floor}
                roomCount={content.rooms.length}
                generating={generating}
                onGenerating={setGenerating}
                onGenerated={afterGenerate}
              />
            )}
          </aside>
        )}
      </div>
      <ModeCapsule editing={editing} directing={directing} onMode={switchMode} />
    </div>
  );
}
