import type { DoorStateInput } from "./play-schema";
import type { RoomState } from "./play-types";

// El «Deshacer» de Dirigir como funciones puras: cada cambio que salió bien deja anotado cómo estaba lo que tocó, y
// deshacer es volver a escribir eso. Vive solo en la pantalla (no sobrevive a recargar) y no hay rehacer.

/** Cómo estaba lo que un cambio tocó. Lo que no figura no se toca al deshacer. */
export type PlayStep = {
  /** Qué se hizo, para el botón («Deshacer: mostrar Cripta»). */
  label: string;
  rooms?: Record<string, RoomState>;
  doors?: Record<string, DoorStateInput>;
  pins?: Record<string, { resolved: boolean }>;
  party?: { roomId: string | null };
  token?: { tokenId: string; floorId: string; col: number; row: number };
  /** Lo pintado con el pincel que borró «Ocultar piso». */
  paint?: { floorId: string; cells: string };
};

/** Cuántos cambios se recuerdan como máximo. */
export const PLAY_HISTORY_LIMIT = 20;

/** Anota un cambio al final. Si se pasa del tope, se olvida el más viejo. */
export const pushStep = (history: readonly PlayStep[], step: PlayStep): PlayStep[] =>
  [...history, step].slice(-PLAY_HISTORY_LIMIT);

/** Quita ESE cambio (y no «el último»): mientras se deshacía pudo haberse anotado otro. */
export const dropStep = (history: readonly PlayStep[], step: PlayStep): PlayStep[] =>
  history.filter((one) => one !== step);
