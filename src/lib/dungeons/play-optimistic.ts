import type { DoorStateInput } from "./play-schema";
import type { PinState, PlayState, RoomState } from "./play-types";
import { NO_PIN_STATE, NO_ROOM_STATE } from "./play-view";
import type { Token } from "./tokens";

// Lo que la pantalla «Dirigir» ya muestra mientras la acción responde. Cada id lleva su propio cambio (no hay
// un único casillero): varias salas, puertas o pines pueden estar en vuelo a la vez sin pisarse. Un cambio solo
// se aplica mientras el servidor siga como estaba (`base`): si llegan datos distintos, deja de valer solo.

/** Un cambio pedido: `base` es lo que había en el servidor, `value` lo que se pidió. `settled`: la acción ya salió bien. */
export type Override<T> = { base: T; value: T; settled?: boolean };

export type PlayOverrides = {
  rooms: Record<string, Override<RoomState>>;
  /** «hidden» = sin fila. */
  doors: Record<string, Override<DoorStateInput>>;
  pins: Record<string, Override<PinState>>;
  /** Un solo grupo por mazmorra: la clave es siempre «party». El valor es el id de la sala (o null = sin sala). */
  party: Record<string, Override<string | null>>;
  /**
   * Por id de ficha; `null` = quitada. Una ficha recién puesta lleva un id provisorio (`new:<participación>`) y
   * su `base` es `null`: el servidor todavía no la tiene.
   */
  tokens: Record<string, Override<Token | null>>;
};

export type OverrideGroup = keyof PlayOverrides;

export const EMPTY_OVERRIDES: PlayOverrides = {
  rooms: {},
  doors: {},
  pins: {},
  party: {},
  tokens: {},
};

type ValueOf<G extends OverrideGroup> = PlayOverrides[G][string]["value"];

/** Agrega (o reemplaza) el cambio de un id, sin tocar los demás. */
export function putOverride<G extends OverrideGroup>(
  overrides: PlayOverrides,
  group: G,
  id: string,
  change: { base: ValueOf<G>; value: ValueOf<G> },
): PlayOverrides {
  return { ...overrides, [group]: { ...overrides[group], [id]: change } };
}

/** Quita los cambios de estos ids (la acción falló y se vuelve a lo que había). */
export function dropOverrides(
  overrides: PlayOverrides,
  group: OverrideGroup,
  ids: readonly string[],
): PlayOverrides {
  if (ids.every((id) => !(id in overrides[group]))) return overrides;
  const rest = { ...overrides[group] };
  for (const id of ids) delete rest[id];
  return { ...overrides, [group]: rest };
}

/** Marca estos cambios como resueltos (la acción salió bien; falta que lleguen los datos nuevos). */
export function settleOverrides(
  overrides: PlayOverrides,
  group: OverrideGroup,
  ids: readonly string[],
): PlayOverrides {
  const next: Record<string, Override<unknown>> = { ...overrides[group] };
  for (const id of ids) {
    const found = next[id];
    if (found) next[id] = { ...found, settled: true };
  }
  return { ...overrides, [group]: next } as PlayOverrides;
}

/** Descarta lo ya resuelto (llegaron datos nuevos o empieza otra acción); lo que sigue en vuelo se queda. */
export function dropSettled(overrides: PlayOverrides): PlayOverrides {
  let changed = false;
  const next: Record<string, Record<string, Override<unknown>>> = {};
  for (const group of Object.keys(overrides) as OverrideGroup[]) {
    next[group] = {};
    for (const [id, entry] of Object.entries(
      overrides[group] as Record<string, Override<unknown>>,
    )) {
      if (entry.settled) changed = true;
      else next[group][id] = entry;
    }
  }
  return changed ? (next as unknown as PlayOverrides) : overrides;
}

// Compara por JSON: sirve porque los dos lados salen siempre con las claves en el mismo orden (el estado del
// servidor y los valores armados acá con `{ ...estado, revealed }`). Si algún día cambia el orden, comparar por campos.
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** El estado a dibujar: el del servidor con los cambios pedidos encima (los que aún valen). No modifica el original. */
export function applyOverrides(state: PlayState, overrides: PlayOverrides): PlayState {
  const roomIds = Object.keys(overrides.rooms);
  const doorIds = Object.keys(overrides.doors);
  const pinIds = Object.keys(overrides.pins);
  const tokenIds = Object.keys(overrides.tokens);
  const partyChange = overrides.party.party;
  if (roomIds.length + doorIds.length + pinIds.length + tokenIds.length === 0 && !partyChange) {
    return state;
  }

  let next = state;
  const rooms = { ...state.rooms };
  for (const id of roomIds) {
    const change = overrides.rooms[id] as Override<RoomState>;
    if (!same(state.rooms[id] ?? NO_ROOM_STATE, change.base)) continue;
    rooms[id] = change.value;
    next = { ...next, rooms };
  }
  const doors = { ...state.doors };
  for (const id of doorIds) {
    const change = overrides.doors[id] as Override<DoorStateInput>;
    if ((state.doors[id] ?? "hidden") !== change.base) continue;
    if (change.value === "hidden") delete doors[id];
    else doors[id] = change.value;
    next = { ...next, doors };
  }
  const pins = { ...state.pins };
  for (const id of pinIds) {
    const change = overrides.pins[id] as Override<PinState>;
    if (!same(state.pins[id] ?? NO_PIN_STATE, change.base)) continue;
    pins[id] = change.value;
    next = { ...next, pins };
  }
  const tokens = { ...state.tokens };
  for (const id of tokenIds) {
    const change = overrides.tokens[id] as Override<Token | null>;
    if (!same(state.tokens[id] ?? null, change.base)) continue;
    // Una ficha puesta que el servidor ya trae (con su id real): se deja la del servidor, no se dibujan dos
    const owner = change.value?.participationId;
    if (
      change.base === null &&
      owner &&
      Object.values(state.tokens).some((t) => t.participationId === owner)
    ) {
      continue;
    }
    if (change.value === null) delete tokens[id];
    else tokens[id] = change.value;
    next = { ...next, tokens };
  }
  if (partyChange && (state.party?.roomId ?? null) === partyChange.base) {
    next = { ...next, party: { roomId: partyChange.value } };
  }
  return next;
}
