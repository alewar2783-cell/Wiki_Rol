// Estado de una mazmorra para UNA partida (mazmorras, etapa 2): qué salas están reveladas o visitadas,
// qué puertas se revelaron o abrieron, qué pines se resolvieron y dónde está el grupo. Todo va indexado por
// id para que la pantalla lo consulte sin recorrer listas; lo que no tiene fila es «sin estado».

/** Estado de una sala en la partida. Sin fila = ni revelada ni visitada. */
export type RoomState = { revealed: boolean; visited: boolean };

/** Estado guardado de una puerta. Sin fila = oculta si es secreta, visible (cerrada) si no. */
export type DoorState = "revealed" | "open";

/** Estado de un pin en la partida. Sin fila = sin resolver. */
export type PinState = { resolved: boolean };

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

/**
 * Lo que la pantalla del GM recibe para dirigir: la partida en curso con el estado de esta mazmorra, o `null` si
 * no hay partida en curso (entonces «Dirigir» solo avisa).
 */
export type PlayInfo = { playthroughName: string; state: PlayState } | null;
