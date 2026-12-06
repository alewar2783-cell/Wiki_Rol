import type { DoorKind, RoomType } from "./types";

// Lo que `get_player_dungeon` le entrega a un jugador (mazmorras, etapa 3): ya recortado en el servidor. Los
// jugadores nunca leen las tablas; no hay descripción, notas del GM, peligro, medidas ni salas ocultas.
// La forma es la del jsonb de la función (claves en camelCase).

export type PlayerFloor = {
  id: string;
  name: string;
  cols: number;
  rows: number;
  position: string;
};

/** Solo salas reveladas con alguna casilla visible. */
export type PlayerRoom = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  name: string;
  roomType: RoomType;
  light: "dark" | "dim" | "lit";
  /** Texto para leer en voz alta (puede ser vacío). */
  readAloud: string;
};

/** Una puerta secreta ya revelada llega como `normal`. */
export type PlayerDoor = {
  id: string;
  x: number;
  y: number;
  side: "n" | "w";
  kind: Exclude<DoorKind, "secret">;
  open: boolean;
};

/** Sin lugar fijo (no puesto en una casilla): `x` e `y` nulos. Nunca lleva notas ni destino. */
export type PlayerPin = {
  id: string;
  x: number | null;
  y: number | null;
  pinType: string;
  label: string;
  quantity: number | null;
  resolved: boolean;
};

/** `colorIndex`: orden de la participación en la partida (para `tokenColor`). */
export type PlayerToken = {
  id: string;
  label: string;
  col: number;
  row: number;
  colorIndex: number;
};

export type PlayerDungeon = {
  dungeon: { id: string; name: string };
  playthroughId: string;
  floors: PlayerFloor[];
  floorId: string;
  cols: number;
  rows: number;
  /** `cols * rows` caracteres `0`/`1` (fila mayor primero): `1` = los jugadores ven esa casilla. */
  visible: string;
  rooms: PlayerRoom[];
  doors: PlayerDoor[];
  pins: PlayerPin[];
  tokens: PlayerToken[];
  /** La sala del grupo, solo si está revelada. */
  partyRoomId: string | null;
};

export type PlayerDungeonSummary = { id: string; name: string };
