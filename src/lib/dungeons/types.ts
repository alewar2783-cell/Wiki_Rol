import type { Recipe } from "@/lib/bestiary/types";
import type { Trap } from "./trap";

// Tipos de las mazmorras (etapa 1). Coordenadas en casillas: x a la derecha, y hacia abajo,
// origen arriba a la izquierda. Una sala ocupa [x, x+w) × [y, y+h).

export type Rect = { x: number; y: number; w: number; h: number };

export const ROOM_TYPES = [
  "entrance",
  "corridor",
  "chamber",
  "treasure",
  "boss",
  "rest",
  "other",
] as const;
export type RoomType = (typeof ROOM_TYPES)[number];

export const DANGERS = ["safe", "low", "medium", "high", "deadly"] as const;
export type Danger = (typeof DANGERS)[number];

export const LIGHTS = ["dark", "dim", "lit"] as const;
export type Light = (typeof LIGHTS)[number];

export const DOOR_KINDS = ["normal", "locked", "secret"] as const;
export type DoorKind = (typeof DOOR_KINDS)[number];

/** `n` = borde de arriba de la casilla; `w` = borde de la izquierda. */
export const DOOR_SIDES = ["n", "w"] as const;
export type DoorSide = (typeof DOOR_SIDES)[number];

export const PIN_KINDS = [
  "enemy",
  "loot",
  "trap",
  "puzzle",
  "npc",
  "object",
  "note",
  "stairs",
] as const;
export type PinKind = (typeof PIN_KINDS)[number];

export type Room = Rect & {
  id: string;
  name: string;
  roomType: RoomType;
  danger: Danger;
  light: Light;
  lengthText: string;
  widthText: string;
  heightText: string;
  readAloud: string;
  description: string;
  gmNotes: string;
};

export type Door = { id: string; x: number; y: number; side: DoorSide; kind: DoorKind };

export type Pin = {
  id: string;
  roomId: string;
  /** Posición relativa a la esquina de la sala; los dos o ninguno. */
  dx: number | null;
  dy: number | null;
  kind: PinKind;
  label: string;
  quantity: number;
  notes: string;
  /** Si los jugadores ven este pin (etapa 2): lo decide el GM en el formulario. */
  playerVisible: boolean;
  /** Solo en un enemigo: qué criatura del bestiario es (la receta). Null: se busca por su etiqueta. */
  beast: Recipe | null;
  /** Solo en una trampa: con qué se tira y cuánto daña. */
  trap: Trap;
  target:
    | { kind: "none" }
    | { kind: "page"; pageId: string; title: string; icon: string | null }
    | { kind: "floor"; floorId: string; floorName: string };
};

export type Floor = { id: string; name: string; cols: number; rows: number; position: string };

export type FloorContent = { rooms: Room[]; doors: Door[]; pins: Pin[] };

export type DungeonSummary = { id: string; name: string; floors: number; rooms: number };
