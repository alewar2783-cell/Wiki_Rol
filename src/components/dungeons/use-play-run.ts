"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useRef, useState } from "react";
import { esDungeons } from "@/i18n/dungeons";
import {
  applyOverrides,
  dropOverrides,
  dropSettled,
  EMPTY_OVERRIDES,
  putOverride,
  settleOverrides,
  type OverrideGroup,
  type PlayOverrides,
} from "@/lib/dungeons/play-optimistic";
import { dropStep, pushStep, type PlayStep } from "@/lib/dungeons/play-history";
import type { DoorStateInput, FloorRevealMode } from "@/lib/dungeons/play-schema";
import type { PinState, PlayState, RoomState } from "@/lib/dungeons/play-types";
import {
  doorKey,
  floorRevealKeys,
  nextDoorState,
  NO_PIN_STATE,
  NO_ROOM_STATE,
  partyKeys,
  roomKey,
  tokenKey,
} from "@/lib/dungeons/play-view";
import type { Door, Room } from "@/lib/dungeons/types";
import {
  restorePlay,
  setDoorState,
  setFloorReveal,
  setParty,
  setPinResolved,
  setPinRevealed,
  setRoomState,
  type PlayOutcome,
} from "@/server/actions/dungeon-play";
import { moveToken } from "@/server/actions/dungeon-tokens";

// Las acciones de «Dirigir» con estado optimista y vuelta atrás. Cada cambio se muestra ya mientras la acción
// responde (por id, así varias salas, puertas o pines pueden estar en vuelo a la vez); si el servidor lo
// rechaza se vuelve a lo que había y el error queda a la vista. Un id con una acción en vuelo ignora toques
// nuevos (dos pedidos sobre lo mismo podrían llegar al revés). Hay un contador de acciones en vuelo por grupo
// de controles para deshabilitar los botones que corresponden.

type Pending = Record<"rooms" | "doors" | "pins" | "party" | "floor" | "tokens", number>;
const undoText = esDungeons.play.undo;
const NO_PENDING: Pending = { rooms: 0, doors: 0, pins: 0, party: 0, floor: 0, tokens: 0 };

type Options = {
  worldSlug: string;
  dungeonId: string;
  /** La partida en curso (`null` = ninguna): lo que se puede deshacer es solo de ella. */
  playthroughId: string | null;
  floorId: string;
  /** Las salas del piso tal como se ven (para «Revelar piso»). */
  rooms: readonly Room[];
  /** Las puertas del piso (ocultar el piso las devuelve a su estado de fábrica). */
  doors: readonly Pick<Door, "id">[];
  /** El estado que llega del servidor (`null` = sin partida en curso). Uno con `failed` no pisa el que ya había. */
  state: PlayState | null;
  setError: (error: string | null) => void;
};

/** Un cambio a pedir: qué mostrar ya (`apply`), a qué ids bloquea y cuál es la acción. */
export type Job = {
  group: keyof Pending;
  /** Claves que quedan ocupadas mientras dura (por ejemplo `room:<id>`). */
  keys: string[];
  /** Los cambios optimistas, por grupo del estado y por id. */
  changes: {
    group: OverrideGroup;
    ids: string[];
    apply: (overrides: PlayOverrides) => PlayOverrides;
  }[];
  call: () => Promise<PlayOutcome>;
  /** Si falla, vuelve a pedir los datos al servidor (cambios que pueden haber quedado a medias). */
  resyncOnError?: boolean;
  /** Cómo estaba lo que toca, para «Deshacer» (se anota solo si sale bien). */
  step?: PlayStep;
};

export function usePlayRun({
  worldSlug,
  dungeonId,
  playthroughId,
  floorId,
  rooms,
  doors,
  state,
  setError,
}: Options) {
  const router = useRouter();
  const [revealOnEnter, setRevealOnEnter] = useState(true);
  const [overrides, setOverrides] = useState<PlayOverrides>(EMPTY_OVERRIDES);
  const [pending, setPending] = useState<Pending>(NO_PENDING);
  const inFlight = useRef(new Set<string>());
  const [history, setHistory] = useState<PlayStep[]>([]);
  const [historyOf, setHistoryOf] = useState(playthroughId);
  if (historyOf !== playthroughId) {
    // Otra partida: deshacer lo de la anterior escribiría en esta
    setHistoryOf(playthroughId);
    setHistory([]);
  }

  // El estado del servidor que se muestra: el último que se leyó bien (una lectura fallida no borra lo que había)
  const [server, setServer] = useState<PlayState | null>(state);
  const [seen, setSeen] = useState<PlayState | null>(state);
  const [seenFloor, setSeenFloor] = useState(floorId);
  if (state !== seen) {
    setSeen(state);
    if (state === null) setServer(null);
    else if (!state.failed || !server) setServer(state);
    // llegaron datos nuevos: lo que ya había salido bien deja de hacer falta (lo que sigue en vuelo, no).
    // Si la lectura falló se sigue mostrando el estado viejo: soltar lo resuelto lo haría «volver atrás»
    if (!state?.failed) setOverrides((current) => dropSettled(current));
  }
  if (seenFloor !== floorId) {
    // Otro piso: lo pedido sobre las salas del anterior ya no se dibuja
    setSeenFloor(floorId);
    setOverrides(EMPTY_OVERRIDES);
  }

  const shown = server ? applyOverrides(server, overrides) : null;

  const perform = async (job: Job): Promise<boolean> => {
    if (job.keys.some((key) => inFlight.current.has(key))) return false;
    for (const key of job.keys) inFlight.current.add(key);
    setError(null);
    setPending((current) => ({ ...current, [job.group]: current[job.group] + 1 }));
    setOverrides((current) =>
      job.changes.reduce((next, one) => one.apply(next), dropSettled(current)),
    );
    let result: PlayOutcome;
    try {
      result = await job.call();
    } catch {
      // Una excepción (respuesta perdida) se trata como un fallo: más abajo vuelve a leer si el job lo pide
      result = { ok: false, error: esDungeons.errors.failed };
    }
    setOverrides((current) =>
      job.changes.reduce(
        (next, one) =>
          result.ok
            ? settleOverrides(next, one.group, one.ids)
            : dropOverrides(next, one.group, one.ids),
        current,
      ),
    );
    const { step } = job;
    if (result.ok && step) setHistory((current) => pushStep(current, step));
    if (!result.ok) {
      setError(result.error);
      if (job.resyncOnError) router.refresh();
    }
    for (const key of job.keys) inFlight.current.delete(key);
    setPending((current) => ({ ...current, [job.group]: current[job.group] - 1 }));
    return result.ok;
  };

  const baseRoom = (roomId: string): RoomState => server?.rooms[roomId] ?? NO_ROOM_STATE;
  const roomChange = (roomId: string, value: RoomState) => ({
    group: "rooms" as const,
    ids: [roomId],
    apply: (o: PlayOverrides) => putOverride(o, "rooms", roomId, { base: baseRoom(roomId), value }),
  });

  const doorChange = (doorId: string, value: DoorStateInput) => ({
    group: "doors" as const,
    ids: [doorId],
    apply: (o: PlayOverrides) =>
      putOverride(o, "doors", doorId, { base: server?.doors[doorId] ?? "hidden", value }),
  });

  const pinChange = (pinId: string, value: PinState) => ({
    group: "pins" as const,
    ids: [pinId],
    apply: (o: PlayOverrides) =>
      putOverride(o, "pins", pinId, {
        base: server?.pins[pinId] ?? NO_PIN_STATE,
        value,
      }),
  });

  const partyChange = (roomId: string | null) => ({
    group: "party" as const,
    ids: ["party"],
    apply: (o: PlayOverrides) =>
      putOverride(o, "party", "party", { base: server?.party?.roomId ?? null, value: roomId }),
  });

  /** Cómo se ven ahora estas salas o puertas: es lo que «Deshacer» va a devolver. */
  const roomsNow = (ids: readonly string[]) =>
    Object.fromEntries(ids.map((id) => [id, shown?.rooms[id] ?? NO_ROOM_STATE]));
  const doorsNow = (ids: readonly string[]) =>
    Object.fromEntries(ids.map((id) => [id, shown?.doors[id] ?? ("hidden" as const)]));
  const roomName = (roomId: string) =>
    rooms.find((room) => room.id === roomId)?.name || esDungeons.defaultRoomName;

  const toggleRoom = (roomId: string) => {
    if (!shown) return;
    const current = shown.rooms[roomId] ?? NO_ROOM_STATE;
    const revealed = !current.revealed;
    return perform({
      group: "rooms",
      keys: [roomKey(roomId)],
      changes: [roomChange(roomId, { ...current, revealed })],
      call: () => setRoomState({ worldSlug, roomId, revealed }),
      step: {
        label: revealed ? undoText.reveal(roomName(roomId)) : undoText.hide(roomName(roomId)),
        rooms: roomsNow([roomId]),
      },
    });
  };

  const cycleDoor = (door: Pick<Door, "id" | "kind">) => {
    if (!shown) return;
    const next = nextDoorState(door.kind, shown.doors[door.id]);
    return perform({
      group: "doors",
      keys: [doorKey(door.id)],
      changes: [doorChange(door.id, next)],
      call: () => setDoorState({ worldSlug, doorId: door.id, state: next }),
      step: { label: undoText.door, doors: doorsNow([door.id]) },
    });
  };

  const togglePin = (pinId: string) => {
    if (!shown) return;
    const current = shown.pins[pinId] ?? NO_PIN_STATE;
    const resolved = !current.resolved;
    return perform({
      group: "pins",
      keys: [`pin:${pinId}`],
      changes: [pinChange(pinId, { ...current, resolved })],
      call: () => setPinResolved({ worldSlug, pinId, resolved }),
      step: { label: undoText.pin, pins: { [pinId]: current } },
    });
  };

  /** Muestra u oculta un pin a los jugadores de esta partida. */
  const revealPin = (pinId: string, revealed: boolean) => {
    if (!shown) return;
    const current = shown.pins[pinId] ?? NO_PIN_STATE;
    return perform({
      group: "pins",
      keys: [`pin:${pinId}`],
      changes: [pinChange(pinId, { ...current, revealed })],
      call: () => setPinRevealed({ worldSlug, pinId, revealed }),
      step: { label: undoText.pin, pins: { [pinId]: current } },
    });
  };

  /** Mueve al grupo a una sala (o lo saca con `null`). Con «Revelar al entrar», la sala queda revelada y visitada. */
  const moveParty = (roomId: string | null) => {
    if (!shown) return;
    const reveal = revealOnEnter && roomId !== null;
    const changes: Job["changes"] = [partyChange(roomId)];
    if (reveal && roomId) changes.push(roomChange(roomId, { revealed: true, visited: true }));
    return perform({
      group: "party",
      keys: partyKeys(roomId, reveal),
      changes,
      call: () => setParty({ worldSlug, dungeonId, roomId, revealOnEnter }),
      step: {
        label: roomId ? undoText.party(roomName(roomId)) : undoText.partyRemove,
        party: { roomId: shown.party?.roomId ?? null },
        ...(reveal && roomId ? { rooms: roomsNow([roomId]) } : {}),
      },
    });
  };

  /**
   * Revela u oculta TODAS las salas del piso. Revelar no toca las puertas; ocultar sí borra el estado de las
   * puertas del piso (así lo hace la acción), y se muestra igual. `paint` es lo pintado que se va a borrar.
   */
  const setFloor = (mode: FloorRevealMode, paint?: PlayStep["paint"]) => {
    if (!shown) return;
    const revealed = mode === "all";
    const ids = rooms.map((room) => room.id);
    const doorIds = doors.map((door) => door.id);
    return perform({
      group: "floor",
      keys: floorRevealKeys(mode, ids, doorIds),
      changes: [
        ...ids.map((id) => roomChange(id, { ...(shown.rooms[id] ?? NO_ROOM_STATE), revealed })),
        ...(revealed ? [] : doorIds.map((id) => doorChange(id, "hidden"))),
      ],
      call: () => setFloorReveal({ worldSlug, floorId, mode }),
      // no es atómica: si falla a mitad, parte de las salas pudo cambiar; se vuelve a leer lo que quedó
      resyncOnError: true,
      step: {
        label: revealed ? undoText.revealFloor : undoText.hideFloor,
        rooms: roomsNow(ids),
        ...(revealed ? {} : { doors: doorsNow(doorIds) }),
        ...(paint ? { paint } : {}),
      },
    });
  };

  /**
   * Deshace el último cambio: escribe de nuevo cómo estaba lo que tocó. Si sale bien devuelve ese cambio (quien
   * llama repone lo pintado, que se guarda aparte); si falla queda para volver a intentarlo.
   */
  const undo = async (): Promise<PlayStep | null> => {
    const step = history.at(-1);
    if (!step || !shown) return null;
    const stepRooms = Object.entries(step.rooms ?? {});
    const stepDoors = Object.entries(step.doors ?? {});
    const stepPins = Object.entries(step.pins ?? {});
    // Una ficha que ya se quitó no se puede devolver a su lugar: se deshace el resto
    const tokenBase = step.token ? server?.tokens[step.token.tokenId] : undefined;
    const token = tokenBase ? step.token : undefined;
    const ok = await perform({
      group: "floor",
      keys: [
        ...stepRooms.map(([id]) => roomKey(id)),
        ...stepDoors.map(([id]) => doorKey(id)),
        ...stepPins.map(([id]) => `pin:${id}`),
        ...(step.party ? partyKeys(null, false) : []),
        ...(token ? [tokenKey(token.tokenId)] : []),
      ],
      changes: [
        ...stepRooms.map(([id, value]) => roomChange(id, value)),
        ...stepDoors.map(([id, value]) => doorChange(id, value)),
        ...stepPins.map(([id, value]) => pinChange(id, value)),
        ...(step.party ? [partyChange(step.party.roomId)] : []),
        ...(token && tokenBase
          ? [
              {
                group: "tokens" as const,
                ids: [token.tokenId],
                apply: (o: PlayOverrides) =>
                  putOverride(o, "tokens", token.tokenId, {
                    base: tokenBase,
                    value: { ...tokenBase, floorId: token.floorId, col: token.col, row: token.row },
                  }),
              },
            ]
          : []),
      ],
      call: async () => {
        if (token) {
          const moved = await moveToken({ worldSlug, ...token, revealOnEnter: false });
          if (!moved.ok) return moved;
        }
        return restorePlay({
          worldSlug,
          dungeonId,
          rooms: stepRooms.map(([roomId, value]) => ({ roomId, ...value })),
          doors: stepDoors.map(([doorId, value]) => ({ doorId, state: value })),
          pins: stepPins.map(([pinId, value]) => ({ pinId, ...value })),
          party: step.party ?? null,
        });
      },
      // Son varias escrituras: si falla a mitad se vuelve a leer lo que quedó
      resyncOnError: true,
    });
    if (!ok) return null;
    setHistory((current) => dropStep(current, step));
    return step;
  };

  return {
    shown,
    readFailed: state?.failed === true,
    /** El estado del servidor sin cambios optimistas (la base de cada cambio pedido). */
    server,
    /** Pide un cambio con su vuelta atrás (lo usan las fichas, que viven en su propio archivo). */
    perform,
    roomChange,
    revealOnEnter,
    setRevealOnEnter,
    pending,
    anyPending: Object.values(pending).some((count) => count > 0),
    toggleRoom,
    cycleDoor,
    togglePin,
    revealPin,
    moveParty,
    setFloor,
    undo,
    /** Qué desharía «Deshacer» ahora; `null` = nada. */
    undoLabel: history.at(-1)?.label ?? null,
    roomsNow,
  };
}
