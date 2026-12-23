// Estado de una mazmorra para UNA partida (mazmorras, etapa 2): qué salas están reveladas o visitadas,
// qué puertas se revelaron o abrieron, qué pines se resolvieron, dónde está el grupo, la niebla pintada de cada
// piso y las fichas de jugadores. Todo va indexado por
// id para que la pantalla lo consulte sin recorrer listas; lo que no tiene fila es «sin estado».

import type { DungeonClock } from "./clock";
import type { Token } from "./tokens";

/** Niebla pintada de un piso: `cells` tiene `cols * rows` símbolos «0»/«1»/«2» (ver `fog.ts`). */
export type FogState = { cols: number; rows: number; cells: string };

/** Estado de una sala en la partida. Sin fila = ni revelada ni visitada. */
export type RoomState = { revealed: boolean; visited: boolean };

/** Estado guardado de una puerta. Sin fila = oculta si es secreta, visible (cerrada) si no. */
export type DoorState = "revealed" | "open";

/**
 * Estado de un pin en la partida. Sin fila = sin resolver. `revealed` = si los jugadores de esta partida lo ven;
 * ausente = lo que diga el propio pin («Visible para jugadores»).
 */
export type PinState = { resolved: boolean; revealed?: boolean };

/** Dónde está el grupo en la mazmorra: `roomId` nulo = en la mazmorra pero sin sala marcada. */
export type Party = { roomId: string | null };

export type PlayState = {
  /** Por id de sala. */
  rooms: Record<string, RoomState>;
  /** Por id de puerta. */
  doors: Record<string, DoorState>;
  /** Por id de pin. */
  pins: Record<string, PinState>;
  /** `null` si todavía no se ubicó al grupo en esta mazmorra. */
  party: Party | null;
  /** Niebla pintada por id de piso. Piso sin entrada = sin niebla (todo «0»). */
  fog: Record<string, FogState>;
  /** Fichas de jugadores por id de ficha (de todos los pisos de la mazmorra). */
  tokens: Record<string, Token>;
  /**
   * Solo está (en `true`) cuando falló la lectura. Una pantalla que ya tenía un estado tiene que
   * CONSERVARLO: una lectura fallida no significa «se borró todo».
   */
  failed?: true;
};

/**
 * La partida sobre la que el GM dirige: la partida en curso (`reason: null`), o por qué no hay ninguna.
 * Se discrimina por `reason`.
 */
export type PlayContext =
  | { reason: null; playthroughId: string; playthroughName: string }
  | { reason: "no-playthrough" | "view-as" };

/** Un jugador de la partida: su participación (la que lleva la ficha) y el nombre de su personaje. */
export type RosterEntry = { participationId: string; name: string };

/** La lista de jugadores de la partida; `failed` = no se pudo leer (no es lo mismo que «no hay jugadores»). */
export type Roster = { entries: RosterEntry[]; failed: boolean };

/**
 * Lo que la pantalla del GM recibe para dirigir: la partida en curso con el estado de esta mazmorra y sus
 * jugadores, o `null` si no hay partida en curso (entonces «Dirigir» solo avisa).
 */
export type PlayInfo = {
  playthroughId: string;
  playthroughName: string;
  state: PlayState;
  roster: Roster;
  /** Turnos, luz y encuentros; `null` = no se pudo leer. */
  clock: DungeonClock | null;
} | null;
