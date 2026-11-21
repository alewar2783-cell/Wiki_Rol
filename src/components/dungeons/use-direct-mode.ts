"use client";

import { EMPTY_PLAY_STATE } from "@/lib/dungeons/play-view";
import type { PlayInfo } from "@/lib/dungeons/play-types";
import type { Door, Floor, Room } from "@/lib/dungeons/types";
import { useFogPaint } from "./use-fog-paint";
import { usePlayRun } from "./use-play-run";
import { usePlayTools } from "./use-play-tools";

// Todo lo de «Dirigir» que la pantalla necesita junta: el estado de la partida con sus acciones, las
// herramientas (y el arrastre de la ficha del grupo), el pincel de niebla y lo que hace un toque sobre una sala o
// una puerta según la herramienta. La pantalla solo reparte el resultado.

type Options = {
  worldSlug: string;
  dungeonId: string;
  floor: Pick<Floor, "id" | "cols" | "rows">;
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
    floorId: floor.id,
    rooms,
    doors,
    state: play?.state ?? null,
    setError,
  });
  const playTools = usePlayTools({
    active: canDirect,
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

  // Según la herramienta, un toque sobre una sala la revela o lleva al grupo; sobre una puerta o un pin cambia
  // su estado. Con el pincel las salas no responden al toque: el gesto es pintar.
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

  // «Ocultar piso» también borra lo pintado con el pincel, pero solo si las salas se ocultaron bien
  const hideFloor = async () => {
    if (await playRun.setFloor("none")) fogPaint.wipe();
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
    hideFloor,
    shownPlay: playRun.shown ?? EMPTY_PLAY_STATE,
    // «Revelar piso» toca solo salas; «Ocultar piso» también borra el estado de las puertas
    floorBusy: busy.rooms + busy.floor + busy.party > 0,
    hideBusy: busy.rooms + busy.floor + busy.party + busy.doors > 0,
  };
}
