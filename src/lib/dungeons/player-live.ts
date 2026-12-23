import type { PlayerDungeon } from "./player-types";

// La vista de jugadores en vivo (mazmorras, etapa 3), como pasos puros (sin React): qué hacer con cada respuesta del
// servidor y con cada aviso. El hook `usePlayerDungeonLive` solo los usa.

/**
 * Lo que devuelve una lectura de la vista de jugadores (consulta y acción). Un error de lectura NO es «no hay nada
 * visible»: `none` es una respuesta del servidor («no hay nada que mostrarte»), `failed` es que no se pudo saber.
 */
export type PlayerRead<T> = { status: "ok"; data: T } | { status: "none" } | { status: "failed" };

export type LiveState = {
  /** Lo que se ve ahora; `null` = el GM volvió a ocultar todo (no hay nada que mostrar). */
  data: PlayerDungeon | null;
  /** `true` cuando la última lectura falló: se sigue mostrando lo último que se supo (aviso «sin conexión»). */
  stale: boolean;
};

export const liveStart = (initial: PlayerDungeon | null): LiveState => ({
  data: initial,
  stale: false,
});

/**
 * El estado tras una lectura. Un fallo (`failed`, o la acción rechazó/no respondió: `"error"`) CONSERVA lo que se
 * veía y solo marca `stale`; una respuesta buena lo reemplaza; `none` dice que ya no hay nada visible.
 */
export function applyRead(prev: LiveState, read: PlayerRead<PlayerDungeon> | "error"): LiveState {
  if (read === "error" || read.status === "failed") return { data: prev.data, stale: true };
  if (read.status === "none") return { data: null, stale: false };
  return { data: read.data, stale: false };
}

/**
 * En qué piso está el grupo según una vista: solo se sabe si su sala se ve en ella (`null` = no se ve ahí). Nunca nombra
 * un piso que los jugadores no puedan ver.
 */
export const partyFloorOf = (data: PlayerDungeon): string | null =>
  data.partyRoomId === null ? null : data.floorId;

/** Lo que devuelve una lectura que sigue al grupo: además, en qué piso está (`null` = no se lo ve en ninguno). */
export type FollowRead =
  | { status: "ok"; data: PlayerDungeon; partyFloorId: string | null }
  | Exclude<PlayerRead<PlayerDungeon>, { status: "ok" }>;

/**
 * El piso a mostrar: el del grupo solo si CAMBIÓ de piso desde la última lectura; si no, el que se estaba mirando (que la
 * persona pudo elegir a mano). `lastParty` sin definir = todavía no se sabía dónde estaba: no se salta.
 */
export function floorToShow(
  wanted: string | null,
  party: string | null,
  lastParty: string | null | undefined,
): string | null {
  return party !== null && lastParty !== undefined && party !== lastParty ? party : wanted;
}

/**
 * El piso que se pide al volver a leer: el que la persona eligió, y si no, el que se está mostrando. Tras cada
 * respuesta buena se sigue el `floorId` que devolvió el servidor (puede haber cambiado de piso si el pedido ya no
 * tenía nada visible).
 */
export function floorToRequest(chosen: string | null, shown: PlayerDungeon | null): string | null {
  return chosen ?? shown?.floorId ?? null;
}

/**
 * ¿Un aviso de `dungeon_events` obliga a releer esta mazmorra? Los avisos sin mazmorra (o con una que no se
 * reconoce) se releen igual: es barato y evita perderse un cambio; solo se salta el de OTRA mazmorra conocida.
 */
export function shouldReload(eventDungeonId: unknown, dungeonId: string): boolean {
  if (typeof eventDungeonId !== "string" || eventDungeonId === "") return true;
  return eventDungeonId === dungeonId;
}
