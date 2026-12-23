"use client";

import { esDungeons } from "@/i18n/dungeons";
import { EMPTY_PLAY_STATE } from "@/lib/dungeons/play-view";
import type { PlayInfo } from "@/lib/dungeons/play-types";
import { playerRows, stackOffsets, tokensOnFloor } from "@/lib/dungeons/token-view";
import type { Door, Floor, Room } from "@/lib/dungeons/types";
import type { TokenLayer } from "./token-marks";
import type { TokenPanelProps } from "./token-panel";
import { useFogPaint } from "./use-fog-paint";
import { usePlayRun } from "./use-play-run";
import { usePlayTools } from "./use-play-tools";
import { useTokenDrag } from "./use-token-drag";
import { useTokenRun } from "./use-token-run";

// Todo lo de «Dirigir» que la pantalla necesita junta: el estado de la partida con sus acciones, las
// herramientas (y el arrastre de la ficha del grupo), el pincel de niebla, las fichas de jugadores y lo que hace
// un toque sobre una sala o una puerta según la herramienta. La pantalla solo reparte el resultado.

const t = esDungeons.play;

type Options = {
  worldSlug: string;
  dungeonId: string;
  floor: Pick<Floor, "id" | "cols" | "rows">;
  /** Los pisos de la mazmorra (el panel de jugadores dice en cuál está la ficha de cada uno). */
  floors: readonly Pick<Floor, "id" | "name">[];
  /** Las salas del piso tal como se ven ahora. */
  rooms: Room[];
  doors: readonly Door[];
  /** La partida en curso con el estado de esta mazmorra (`null` si no hay). */
  play: PlayInfo;
  /** Dirigir está prendido, la pantalla es grande y hay partida en curso: se puede cambiar el estado. */
  canDirect: boolean;
  cell: number;
  setError: (error: string | null) => void;
  /** Tocar una sala siempre la elige, para ver su ficha. */
  onSelectRoom: (roomId: string) => void;
};

export function useDirectMode({
  worldSlug,
  dungeonId,
  floor,
  floors,
  rooms,
  doors,
  play,
  canDirect,
  cell,
  setError,
  onSelectRoom,
}: Options) {
  const playRun = usePlayRun({
    worldSlug,
    dungeonId,
    playthroughId: play?.playthroughId ?? null,
    floorId: floor.id,
    rooms,
    doors,
    state: play?.state ?? null,
    setError,
  });
  const playTools = usePlayTools({
    active: canDirect,
    floorId: floor.id,
    cell,
    rooms,
    // Soltar la ficha donde ya estaba no hace nada (para revelar de nuevo está tocar la sala)
    onDrop: (roomId) => {
      if (playRun.shown?.party?.roomId !== roomId) void playRun.moveParty(roomId);
    },
  });
  const directTool = playTools.tool;

  // El pincel de niebla: pinta con el puntero sobre el plano solo con esa herramienta (y pantalla grande)
  const paintActive = canDirect && directTool === "paint";
  const fogPaint = useFogPaint({
    worldSlug,
    floorId: floor.id,
    cols: floor.cols,
    rows: floor.rows,
    cell,
    server: playRun.shown?.fog[floor.id]?.cells ?? null,
    serverStale: playRun.readFailed,
    painting: paintActive,
    setError,
  });

  // Las fichas de jugadores: se ven siempre que se dirige; con la herramienta Jugadores se arrastran y se ponen
  const playersActive = canDirect && directTool === "players";
  const shownPlay = playRun.shown ?? EMPTY_PLAY_STATE;
  const roster = play?.roster.entries ?? [];
  const tokenRun = useTokenRun({
    worldSlug,
    floorId: floor.id,
    cols: floor.cols,
    rows: floor.rows,
    rooms,
    roster,
    shown: playRun.shown,
    server: playRun.server,
    revealOnEnter: playRun.revealOnEnter,
    perform: playRun.perform,
    roomChange: playRun.roomChange,
    roomsNow: playRun.roomsNow,
    setError,
  });
  const tokenDrag = useTokenDrag({
    active: playersActive,
    cell,
    cols: floor.cols,
    rows: floor.rows,
    onMove: (tokenId, col, row) => void tokenRun.move(tokenId, col, row, playRun.revealOnEnter),
    onPlace: (participationId, col, row) => void tokenRun.placeAt(participationId, col, row),
  });
  const players = playerRows(roster, shownPlay.tokens, floor.id, floors);
  const here = tokensOnFloor(shownPlay.tokens, floor.id);
  const tokenLayer: TokenLayer = {
    items: here,
    colors: Object.fromEntries(
      players.flatMap((row) => (row.participationId ? [[row.participationId, row.color]] : [])),
    ),
    offsets: stackOffsets(here),
    dragging: tokenDrag.dragging,
    selectedParticipationId: tokenDrag.selectedId,
    onPointerDown: playersActive ? tokenDrag.onTokenPointerDown : undefined,
  };
  const tokenPanel: TokenPanelProps | null = playersActive
    ? {
        rows: players,
        rosterFailed: play?.roster.failed ?? false,
        selectedId: tokenDrag.selectedId,
        revealOnEnter: playRun.revealOnEnter,
        busy: playRun.pending.tokens > 0,
        onSelect: tokenDrag.setSelectedId,
        onPut: (participationId) => void tokenRun.put(participationId),
        onRemove: (tokenId) => void tokenRun.remove(tokenId),
        onPutAll: tokenRun.putAll,
        onRevealOnEnter: playRun.setRevealOnEnter,
      }
    : null;

  // Con «Mirar», un toque sobre una sala solo abre su ficha. Según la herramienta, la revela o lleva al grupo; sobre
  // una puerta o un pin cambia su estado. Con el pincel las salas no responden al toque: el gesto es pintar.
  const roomClick = (roomId: string) => {
    onSelectRoom(roomId);
    if (!canDirect) return;
    if (directTool === "reveal") void playRun.toggleRoom(roomId);
    else if (directTool === "party") void playRun.moveParty(roomId);
  };
  const doorClick = (doorId: string) => {
    const door = doors.find((one) => one.id === doorId);
    if (door) void playRun.cycleDoor(door);
  };

  const revealFloor = () => {
    if (window.confirm(t.revealFloorConfirm)) void playRun.setFloor("all");
  };
  // «Ocultar piso» también borra lo pintado con el pincel, pero solo si las salas se ocultaron bien
  const hideFloor = async () => {
    if (!window.confirm(t.hideFloorConfirm)) return;
    const paint = fogPaint.canClear ? { floorId: floor.id, cells: fogPaint.cells } : undefined;
    if (await playRun.setFloor("none", paint)) fogPaint.wipe();
  };

  // «Revelar tocando salas»: el atajo de un toque por sala, que hay que pedir a propósito
  const toggleTapReveal = () => {
    if (directTool === "reveal") playTools.setTool("look");
    else if (window.confirm(t.tapReveal.confirm)) playTools.setTool("reveal");
  };

  const undo = async () => {
    const step = await playRun.undo();
    if (!step?.paint) return;
    const { floorId, cells } = step.paint;
    fogPaint.restore(floorId, cells, playRun.shown?.fog[floorId]?.cells ?? null);
  };

  const busy = playRun.pending;
  return {
    playRun,
    playTools,
    fogPaint,
    directTool,
    paintActive,
    roomClick,
    doorClick,
    revealFloor,
    hideFloor,
    toggleTapReveal,
    undo,
    shownPlay,
    tokenLayer,
    tokenPanel,
    /** Los gestos del plano de «Dirigir» (pincel o fichas); sin herramienta de puntero, ninguno. */
    canvasHandlers: paintActive ? fogPaint.handlers : playersActive ? tokenDrag.canvasHandlers : {},
    // «Revelar piso» toca solo salas; «Ocultar piso» también borra el estado de las puertas
    floorBusy: busy.rooms + busy.floor + busy.party > 0,
    hideBusy: busy.rooms + busy.floor + busy.party + busy.doors > 0,
  };
}
